import os
import json
import logging
import shutil
import subprocess
import re
from typing import Dict, Optional, List, Tuple

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")


def _npx_command() -> str:
    return shutil.which("npx") or shutil.which("npx.cmd") or "npx"


def run_cmd(cmd, cwd: str, timeout: Optional[int] = None) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=timeout)


def parse_lcov(lcov_path: str) -> Dict[str, float]:
    total = 0
    hit = 0
    with open(lcov_path, "r", encoding="utf-8") as file:
        for line in file:
            if line.startswith("DA:"):
                _, data = line.split(":", 1)
                _, count = data.split(",")
                total += 1
                if int(count) > 0:
                    hit += 1
    coverage = 0.0 if total == 0 else (hit / total) * 100
    return {"lines_total": total, "lines_covered": hit, "lines_coverage": coverage}


def parse_coverage(contract_root: str) -> Dict[str, float]:
    coverage_json = os.path.join(contract_root, "coverage", "coverage.json")
    lcov = os.path.join(contract_root, "coverage", "lcov.info")

    if os.path.exists(coverage_json):
        with open(coverage_json, "r", encoding="utf-8") as file:
            data = json.load(file)
        return {
            "statements_total": data.get("statements", {}).get("total", 0),
            "statements_covered": data.get("statements", {}).get("covered", 0),
            "statements_coverage": data.get("statements", {}).get("pct", 0.0),
            "branches_total": data.get("branches", {}).get("total", 0),
            "branches_covered": data.get("branches", {}).get("covered", 0),
            "branches_coverage": data.get("branches", {}).get("pct", 0.0),
            "functions_total": data.get("functions", {}).get("total", 0),
            "functions_covered": data.get("functions", {}).get("covered", 0),
            "functions_coverage": data.get("functions", {}).get("pct", 0.0),
            "lines_total": data.get("lines", {}).get("total", 0),
            "lines_covered": data.get("lines", {}).get("covered", 0),
            "lines_coverage": data.get("lines", {}).get("pct", 0.0),
        }

    if os.path.exists(lcov):
        line_stats = parse_lcov(lcov)
        return {
            "statements_total": 0,
            "statements_covered": 0,
            "statements_coverage": 0.0,
            "branches_total": 0,
            "branches_covered": 0,
            "branches_coverage": 0.0,
            "functions_total": 0,
            "functions_covered": 0,
            "functions_coverage": 0.0,
            "lines_total": line_stats["lines_total"],
            "lines_covered": line_stats["lines_covered"],
            "lines_coverage": line_stats["lines_coverage"],
        }

    return {
        "statements_total": 0,
        "statements_covered": 0,
        "statements_coverage": 0.0,
        "branches_total": 0,
        "branches_covered": 0,
        "branches_coverage": 0.0,
        "functions_total": 0,
        "functions_covered": 0,
        "functions_coverage": 0.0,
        "lines_total": 0,
        "lines_covered": 0,
        "lines_coverage": 0.0,
    }


class SolidityRunner:
    """A minimal runner to execute Truffle tests and generate coverage for Solidity projects.

    Usage:
      runner = SolidityRunner(tests_dir=<path to js tests>, contract_root=<solidity project root>)
      ok, cov = runner.start_single_test()
    """

    def __init__(self, tests_dir: str, contract_root: str, timeout: Optional[int] = None):
        self.tests_dir = tests_dir
        self.contract_root = contract_root
        self.timeout = timeout

    def _find_test_files(self) -> List[str]:
        if not os.path.isdir(self.tests_dir):
            return []
        files = []
        for f in os.listdir(self.tests_dir):
            if not f.endswith('.js'):
                continue
            # skip hidden/config files like .solcover.js, truffle-config.js
            if f.startswith('.') or 'solcover' in f.lower() or 'truffle-config' in f.lower():
                continue
            # prefer files that look like tests (contain 'test')
            if 'test' in f.lower():
                files.append(os.path.join(self.tests_dir, f))
        return files

    def _module_exists(self, node_modules_dir: str, module_name: str) -> bool:
        if module_name.startswith("@"):
            parts = module_name.split("/", 1)
            if len(parts) < 2:
                return False
            scope, name = parts
            return os.path.exists(os.path.join(node_modules_dir, scope, name))
        return os.path.exists(os.path.join(node_modules_dir, module_name))

    def _find_missing_modules(self, node_modules_dir: str, tests_dir: str) -> list:
        require_re = re.compile(r"(?<![\w$.])require\(['\"]([^'\"]+)['\"]\)")
        missing = set()
        if not os.path.isdir(tests_dir):
            return []
        for name in os.listdir(tests_dir):
            if not name.endswith('.js'):
                continue
            test_file = os.path.join(tests_dir, name)
            try:
                with open(test_file, 'r', encoding='utf-8') as file:
                    content = file.read()
            except OSError:
                continue
            for match in require_re.findall(content):
                if match.startswith('.'):
                    continue
                module_name = match.split('/')[0] if not match.startswith('@') else '/'.join(match.split('/')[:2])
                if not self._module_exists(node_modules_dir, module_name):
                    missing.add(module_name)
        return sorted(missing)

    def _ensure_solcover_config(self, contract_root: str) -> None:
        # prefer CommonJS .cjs so it works when package.json has type=module
        config_path = os.path.join(contract_root, '.solcover.cjs')
        if os.path.exists(config_path):
            return
        content = (
            "const ganache = require(\"ganache-cli\");\n\n"
            "module.exports = {\n"
            "  provider: ganache.provider({\n"
            "    mnemonic: \"test test test test test test test test test test test junk\",\n"
            "    network_id: 5777,\n"
            "    gasLimit: 0x1fffffffffffff\n"
            "  }),\n"
            "  mocha: {\n"
            "    timeout: 0\n"
            "  }\n"
            "};\n"
        )
        with open(config_path, 'w', encoding='utf-8') as file:
            file.write(content)

    def _ensure_truffle_config(self, contract_root: str, solc_version: str = '0.8.17') -> None:
        cfg_path = os.path.join(contract_root, 'truffle-config.cjs')
        if os.path.exists(cfg_path):
            return
        # include a dedicated 'coverage' network so solidity-coverage / Truffle
        # detects a network_id for coverage runs and does not error.
        content = (
            "module.exports = {\n"
            "  plugins: ['solidity-coverage'],\n"
            "  solcoverjs: '.solcover.cjs',\n"
            "  networks: {\n"
            "    development: {\n"
            "      host: '127.0.0.1',\n"
            "      port: 8545,\n"
            "      network_id: '*',\n"
            "    },\n"
            "    coverage: {\n"
            "      host: '127.0.0.1',\n"
            "      port: 8545,\n"
            "      network_id: '*',\n"
            "      gas: 0x1fffffffffffff\n"
            "    },\n"
            "  },\n"
            "  compilers: {\n"
            "    solc: {\n"
            f"      version: '{solc_version}',\n"
            "      settings: { optimizer: { enabled: true, runs: 200 } }\n"
            "    }\n"
            "  }\n"
            "};\n"
        )
        try:
            with open(cfg_path, 'w', encoding='utf-8') as f:
                f.write(content)
        except Exception:
            pass

        # also write a truffle-config.js (CommonJS) for compatibility
        cfg_js = os.path.join(contract_root, 'truffle-config.js')
        try:
            with open(cfg_js, 'w', encoding='utf-8') as f:
                f.write(content)
        except Exception:
            pass

    def _ensure_truffle_project(self, tests_dir: str) -> Tuple[bool, str]:
        """Ensure basic truffle project layout and run `truffle init` if needed.

        Returns (ok, message). Saves init stdout/stderr into tests_dir.
        """
        def _save(name, text):
            try:
                with open(os.path.join(tests_dir, name), 'w', encoding='utf-8') as f:
                    f.write(text or '')
            except Exception:
                pass

        # create basic folders if missing
        created = False
        for d in ('contracts', 'migrations', 'test'):
            p = os.path.join(self.contract_root, d)
            if not os.path.exists(p):
                try:
                    os.makedirs(p, exist_ok=True)
                    created = True
                except Exception:
                    pass

        # if migrations missing or package.json newly created, try `truffle init`
        migrations_dir = os.path.join(self.contract_root, 'migrations')
        if not os.path.exists(migrations_dir) or created:
            # prefer local truffle binary
            local_truffle = os.path.join(self.contract_root, 'node_modules', '.bin', 'truffle')
            if os.path.exists(local_truffle) and os.access(local_truffle, os.X_OK):
                cmd = [local_truffle, 'init']
            else:
                cmd = [_npx_command(), 'truffle', 'init']
            proc = run_cmd(cmd, cwd=self.contract_root, timeout=self.timeout)
            _save('truffle_init.stdout.txt', proc.stdout)
            _save('truffle_init.stderr.txt', proc.stderr)
            if proc.returncode != 0:
                return False, 'TRUFFLE_INIT_FAILED'
        return True, ''

    def _ensure_node_modules(self) -> Tuple[bool, str]:
        node_modules_dir = os.path.join(self.contract_root, 'node_modules')
        if os.path.exists(node_modules_dir):
            return True, ""
        # If no local node_modules, allow using global npx/truffle if available
        if shutil.which('truffle') or shutil.which('npx'):
            return True, ""
        return False, "MISSING_NODE_MODULES"

    def _ensure_project_dependencies(self, tests_dir: str) -> Tuple[bool, str]:
        """Ensure `truffle` and `solidity-coverage` are installed locally in the project.

        Returns (ok, message). Installs non-interactively when needed and saves install logs
        into `tests_dir` as `npm_install.stdout.txt` and `npm_install.stderr.txt`.
        """
        node_bin = os.path.join(self.contract_root, 'node_modules', '.bin')
        truffle_bin = os.path.join(node_bin, 'truffle')
        coverage_pkg = os.path.join(self.contract_root, 'node_modules', 'solidity-coverage')

        def _save(name, text):
            try:
                with open(os.path.join(tests_dir, name), 'w', encoding='utf-8') as f:
                    f.write(text or '')
            except Exception:
                pass

        need_install = False
        if not (os.path.exists(truffle_bin) and os.access(truffle_bin, os.X_OK)):
            need_install = True
        if not os.path.exists(coverage_pkg):
            need_install = True

        if not need_install:
            return True, ""

        # Ensure package.json exists to make installs non-interactive
        pkgjson = os.path.join(self.contract_root, 'package.json')
        if not os.path.exists(pkgjson):
            init_proc = run_cmd([shutil.which('npm') or 'npm', 'init', '-y'], cwd=self.contract_root, timeout=self.timeout)
            _save('npm_init.stdout.txt', init_proc.stdout)
            _save('npm_init.stderr.txt', init_proc.stderr)
            if init_proc.returncode != 0:
                return False, 'NPM_INIT_FAILED'

        # Install specific versions that we know work
        install_cmd = [shutil.which('npm') or 'npm', 'install', '--no-audit', '--no-fund', '--legacy-peer-deps', 'truffle@5.11.5', 'solidity-coverage@0.7.21']
        proc = run_cmd(install_cmd, cwd=self.contract_root, timeout=1800)
        _save('npm_install.stdout.txt', proc.stdout)
        _save('npm_install.stderr.txt', proc.stderr)
        if proc.returncode != 0:
            return False, 'NPM_INSTALL_FAILED'

        # ensure coverage and truffle config files exist in the project root
        try:
            self._ensure_solcover_config(self.contract_root)
            self._ensure_truffle_config(self.contract_root)
            # attempt to initialize basic truffle project structure
            try:
                self._ensure_truffle_project(tests_dir)
            except Exception:
                pass
        except Exception:
            pass

        return True, ''

    def run_test_file(self, test_file: str) -> Tuple[bool, str, str]:
        # Ensure node modules present or npx available
        node_modules_dir = os.path.join(self.contract_root, 'node_modules')
        tests_dir = os.path.dirname(test_file)

        # Save logs into tests_dir
        def _save(name, text):
            try:
                with open(os.path.join(tests_dir, name), 'w', encoding='utf-8') as f:
                    f.write(text or '')
            except Exception:
                pass

        logging.info("Running Truffle test for %s", os.path.relpath(test_file, self.contract_root))

        # prefer local truffle binary from node_modules, fallback to npx
        local_truffle = os.path.join(self.contract_root, 'node_modules', '.bin', 'truffle')
        rel = os.path.relpath(test_file, start=self.contract_root)
        # try to auto-install deps if missing (best-effort)
        try:
            ok_dep, msg_dep = self._ensure_project_dependencies(tests_dir)
            if not ok_dep:
                logging.warning('Project dependency install failed: %s', msg_dep)
        except Exception:
            pass
        # determine config file name if present
        cfg_candidates = ['truffle-config.cjs', 'truffle-config.js', 'truffle.js']
        cfg_file = None
        for c in cfg_candidates:
            if os.path.exists(os.path.join(self.contract_root, c)):
                cfg_file = c
                break

        if os.path.exists(local_truffle) and os.access(local_truffle, os.X_OK):
            if cfg_file:
                test_cmd = [local_truffle, 'test', rel, '--config', cfg_file]
                cov_cmd = [local_truffle, 'run', 'coverage', '--config', cfg_file]
            else:
                test_cmd = [local_truffle, 'test', rel]
                cov_cmd = [local_truffle, 'run', 'coverage']
        else:
            if cfg_file:
                test_cmd = [_npx_command(), 'truffle', 'test', rel, '--config', cfg_file]
                cov_cmd = [_npx_command(), 'truffle', 'run', 'coverage', '--config', cfg_file]
            else:
                test_cmd = [_npx_command(), 'truffle', 'test', rel]
                cov_cmd = [_npx_command(), 'truffle', 'run', 'coverage']

        # ensure .solcover.js (best-effort)
        try:
            self._ensure_solcover_config(self.contract_root)
        except Exception:
            pass
        # ensure truffle config exists (always attempt)
        try:
            self._ensure_truffle_config(self.contract_root)
        except Exception:
            pass

        # run truffle test (single file)
        # start ganache provider if needed
        ganache_proc = None
        def _start_ganache(tests_dir):
            # prefer local ganache binary (ganache-cli or ganache)
            local_ganache = os.path.join(self.contract_root, 'node_modules', '.bin', 'ganache-cli')
            local_ganache_alt = os.path.join(self.contract_root, 'node_modules', '.bin', 'ganache')
            if os.path.exists(local_ganache) and os.access(local_ganache, os.X_OK):
                cmd = [local_ganache, '-p', '8545', '-m', 'test test test test test test test test test test test junk']
            elif os.path.exists(local_ganache_alt) and os.access(local_ganache_alt, os.X_OK):
                cmd = [local_ganache_alt, '-p', '8545', '-m', 'test test test test test test test test test test test junk']
            else:
                cmd = [_npx_command(), 'ganache-cli', '-p', '8545', '-m', 'test test test test test test test test test test test junk']
            try:
                proc = subprocess.Popen(cmd, cwd=self.contract_root, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
                # give it a moment to start
                import time as _t
                _t.sleep(0.8)
                return proc
            except Exception:
                return None

        try:
            ganache_proc = _start_ganache(tests_dir)
        except Exception:
            ganache_proc = None

        test_proc = run_cmd(test_cmd, cwd=self.contract_root, timeout=self.timeout)
        _save('truffle.stdout.txt', test_proc.stdout)
        _save('truffle.stderr.txt', test_proc.stderr)

        success = test_proc.returncode == 0
        if not success:
            logging.error('TRUFFLE_TEST_FAILED')
            return False, test_proc.stdout or '', test_proc.stderr or ''

        # run coverage
        cov_proc = run_cmd(cov_cmd, cwd=self.contract_root, timeout=self.timeout)
        _save('solidity_coverage.stdout.txt', cov_proc.stdout)
        _save('solidity_coverage.stderr.txt', cov_proc.stderr)

        if cov_proc.returncode != 0:
            logging.error('COVERAGE_FAILED')
            return True, test_proc.stdout or '', cov_proc.stderr or ''
        # stop ganache if we started one
        try:
            if ganache_proc is not None:
                ganache_proc.terminate()
        except Exception:
            pass

        # parse coverage and return
        cov = parse_coverage(self.contract_root)
        try:
            with open(os.path.join(tests_dir, 'coverage.json'), 'w', encoding='utf-8') as f:
                json.dump(cov, f, indent=2, ensure_ascii=False)
        except Exception:
            pass

        return True, test_proc.stdout or '', test_proc.stderr or ''

    def start_single_test(self) -> Tuple[bool, Dict[str, float]]:
        files = self._find_test_files()
        if not files:
            logging.error("No test files found in %s", self.tests_dir)
            return False, {}

        ok, msg = self._ensure_node_modules()
        if not ok:
            logging.error(msg)
            return False, {}

        test_file = files[0]
        success, stdout, stderr = self.run_test_file(test_file)
        if not success:
            logging.error("TRUFFLE_TEST_FAILED")
            logging.error(stdout)
            logging.error(stderr)
            return False, {}

        logging.info("Running coverage (truffle run coverage)")
        # prefer local truffle if available
        local_truffle = os.path.join(self.contract_root, 'node_modules', '.bin', 'truffle')
        if os.path.exists(local_truffle) and os.access(local_truffle, os.X_OK):
            cov_cmd = [local_truffle, 'run', 'coverage']
        else:
            cov_cmd = [_npx_command(), 'truffle', 'run', 'coverage']

        cov = run_cmd(cov_cmd, cwd=self.contract_root, timeout=self.timeout)
        if cov.returncode != 0:
            logging.error("COVERAGE_FAILED")
            logging.error(cov.stdout)
            logging.error(cov.stderr)
            return False, {}

        coverage = parse_coverage(self.contract_root)
        logging.info("Coverage: %s", coverage)
        return True, coverage

    def start_all_tests(self) -> List[Dict[str, object]]:
        results = []
        files = self._find_test_files()
        ok, msg = self._ensure_node_modules()
        if not ok:
            logging.error(msg)
            return results

        for test_file in files:
            test_name = os.path.basename(test_file)
            success, stdout, stderr = self.run_test_file(test_file)
            if not success:
                results.append({"test": test_name, "status": "failed", "stdout": stdout, "stderr": stderr})
                continue
            cov = run_cmd([_npx_command(), 'truffle', 'run', 'coverage'], cwd=self.contract_root, timeout=self.timeout)
            if cov.returncode != 0:
                results.append({"test": test_name, "status": "coverage_failed", "stdout": cov.stdout, "stderr": cov.stderr})
                continue
            coverage = parse_coverage(self.contract_root)
            results.append({"test": test_name, "status": "ok", "coverage": coverage})

        return results

    # Backwards-compatible alias for older callers expecting `start_all_test`
    def start_all_test(self) -> List[Dict[str, object]]:
        return self.start_all_tests()


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--tests_dir", required=True)
    parser.add_argument("--contract_root", required=True)
    args = parser.parse_args()

    runner = SolidityRunner(args.tests_dir, args.contract_root)
    ok, coverage = runner.start_single_test()
    if ok:
        print(json.dumps(coverage, indent=2))
    else:
        print("TRUFFLE_TEST_FAILED")
