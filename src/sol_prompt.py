"""Utilities for Solidity prompting. Currently minimal placeholder to avoid import errors.
"""


def sanitize_js_test(code: str) -> str:
    """Strip surrounding markdown code fences if present."""
    if code.strip().startswith('```') and code.strip().endswith('```'):
        return '\n'.join(code.strip().split('```')[1:])
    return code
