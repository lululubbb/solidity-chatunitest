import re
import os
import json


class SolidityParser():
    """
    A lightweight Solidity parser that extracts contract and function
    metadata into the same JSON structure expected by existing
    `parse_data.py` so the rest of the pipeline (DB import / export)
    can be reused.

    This is intentionally conservative (regex-based) to avoid adding
    heavy external dependencies; it extracts contract name, functions
    (name, params, visibility, mutability, returns) and source snippets.
    """

    FN_RE = re.compile(
        r"function\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*([^\{;]*)",
        re.M)

    CONTRACT_RE = re.compile(r"contract\s+([A-Za-z0-9_]+)")

    def __init__(self):
        pass

    def parse_file(self, file_path):
        """Parse a .sol file and return a list with a single class/contract metadata dict."""
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                src = f.read()
        except Exception:
            return []
        src = re.sub(r"/\*.*?\*/", "", src, flags=re.DOTALL)
        # 2. 剔除单行注释 // ...
        src = re.sub(r"//.*?$", "", src, flags=re.M)
        # 3. 剔除双引号字符串 "..."
        src = re.sub(r'"(?:\\.|[^"\\])*"', "", src)
        # 4. 剔除单引号字符串 '...'
        src = re.sub(r"'(?:\\.|[^'\\])*'", "", src)
        # 5. 剔除多余空白，简化后续匹配
        src = re.sub(r"\s+", " ", src).strip()
        
        contracts = []
        for m in SolidityParser.CONTRACT_RE.finditer(src):
            cname = m.group(1)
            # heuristically find contract body start
            contract_start = m.start()
            # naive body extraction: from contract keyword to next 'contract' or EOF
            next_contract = SolidityParser.CONTRACT_RE.search(src, m.end())
            contract_end = next_contract.start() if next_contract else len(src)
            contract_src = src[contract_start:contract_end]

            methods = []
            for fn in SolidityParser.FN_RE.finditer(contract_src):
                method_name = fn.group(1)
                params = fn.group(2).strip()
                tail = fn.group(3).strip()
                # visibility / mutability / returns may be in tail
                visibility = ''
                mutability = ''
                returns = ''
                # find returns(...) if present
                r = re.search(r"returns\s*\(([^)]*)\)", tail)
                if r:
                    returns = r.group(1).strip()
                # visibility
                for v in ('public', 'external', 'internal', 'private'):
                    if v in tail:
                        visibility = v
                        break
                for mty in ('view', 'pure', 'payable', 'nonpayable'):
                    if mty in tail:
                        mutability = mty
                        break

                # source snippet: try to extract function body if present
                fn_start = fn.start()
                # find the opening brace following the match
                brace_pos = contract_src.find('{', fn.end())
                if brace_pos != -1:
                    # find matching closing brace (simple counter)
                    i = brace_pos
                    depth = 0
                    while i < len(contract_src):
                        if contract_src[i] == '{':
                            depth += 1
                        elif contract_src[i] == '}':
                            depth -= 1
                            if depth == 0:
                                break
                        i += 1
                    fn_src = contract_src[fn.start():i+1]
                else:
                    # interface or external declaration without body
                    # take line
                    ln_end = contract_src.find('\n', fn.end())
                    fn_src = contract_src[fn.start(): ln_end if ln_end!=-1 else fn.end()]

                m = {
                    'method_name': method_name,
                    'm_sig': f"{visibility} {returns} {method_name}({params})",
                    'parameters': method_name + '(' + params + ')',
                    'modifiers': visibility + ' ' + mutability,
                    'return': returns,
                    'signature': f"{returns} {method_name}({params})",
                    'class_method_signature': f"{cname}.{method_name}({params})",
                    'source_code': fn_src,
                    'is_constructor': False,
                    'is_get_set': False,
                    'use_field': False,
                    'm_deps': {}
                }
                methods.append(m)

            class_meta = {
                'class_name': cname,
                'superclass': '',
                'interfaces': '',
                'c_sig': contract_src.split('{', 1)[0].strip(),
                'has_constructor': any('constructor' in s for s in contract_src.split()),
                'fields': [],
                'methods': methods,
                'argument_list': '',
                'class_path': file_path
            }
            contracts.append(class_meta)

        # if no explicit contract matched, return empty
        return contracts
