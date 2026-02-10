import os
import json
import logging
from typing import Dict, Any
from solidity_runner import SolidityRunner, parse_coverage, run_cmd, _npx_command

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")


def run_js_test(temp_dir: str, class_path: str, test_code: str, test_filename: str = "test.js", run_coverage: bool = True) -> Dict[str, Any]:
    """Write test to temp_dir, run Truffle test and coverage, save logs, and return run metadata."""
    os.makedirs(temp_dir, exist_ok=True)
    test_path = os.path.join(temp_dir, test_filename)
    # write test code
    with open(test_path, 'w', encoding='utf-8') as f:
        f.write(test_code)

    # Prefer class_path's directory when it exists; otherwise fall back to temp_dir
    contract_root = None
    if class_path:
        try:
            dirpath = os.path.dirname(class_path)
            if dirpath and os.path.exists(dirpath):
                contract_root = dirpath
        except Exception:
            contract_root = None
    if not contract_root:
        contract_root = temp_dir

    runner = SolidityRunner(tests_dir=temp_dir, contract_root=contract_root)

    result: Dict[str, Any] = {}

    # Run test
    success, stdout, stderr = runner.run_test_file(test_path)
    result['test_success'] = success
    result['test_stdout'] = stdout
    result['test_stderr'] = stderr

    if not success:
        # crude compile/runtime error detection
        compile_error = 'Compilation' in stderr or 'Error' in stderr or 'compile' in stderr.lower()
        result['compile_error'] = compile_error

    # Run coverage if requested
    if run_coverage and success:
        cov_proc = run_cmd([_npx_command(), 'truffle', 'run', 'coverage'], cwd=contract_root)
        try:
            with open(os.path.join(temp_dir, 'solidity_coverage.stdout.txt'), 'w', encoding='utf-8') as f:
                f.write(cov_proc.stdout)
        except Exception:
            pass
        try:
            with open(os.path.join(temp_dir, 'solidity_coverage.stderr.txt'), 'w', encoding='utf-8') as f:
                f.write(cov_proc.stderr)
        except Exception:
            pass

        if cov_proc.returncode == 0:
            cov = parse_coverage(contract_root)
            result['coverage'] = cov
            result['coverage_json'] = cov
        else:
            result['coverage_error'] = True

    # write run summary
    try:
        with open(os.path.join(temp_dir, 'sol_run.log'), 'w', encoding='utf-8') as f:
            json.dump(result, f, indent=2, ensure_ascii=False)
    except Exception:
        pass

    return result
