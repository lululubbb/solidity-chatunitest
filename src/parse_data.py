"""
This file is for parsing the .json data.
And insert them into Current Database.

Author: Xie zhuokui
Date: 2023-04-01
"""

import json
import os
from database import database


def parse_data(dir_path: str):
    """
    Parse the data from .json files.
    :param dir_path: the path of the .json files.
    :return: None
    """
    db = database()
    for root, dirs, files in os.walk(dir_path):
        for filename in files:
            if filename.endswith('.json'):
                with open(os.path.join(root, filename), "r") as f:
                    json_data = json.load(f)

                for class_data in json_data:
                    # Get class data safely using .get() to tolerate missing keys
                    project_name = class_data.get('project_name', '')
                    class_name = class_data.get('class_name', '')
                    class_path = class_data.get('class_path', '')
                    c_sig = class_data.get('c_sig', '')

                    superclass_val = class_data.get('superclass', '')
                    if superclass_val:
                        # superclass may be a string like 'extends X' or similar
                        try:
                            super_class = superclass_val.split(' ')[1]
                        except Exception:
                            super_class = str(superclass_val)
                    else:
                        super_class = ""

                    imports_val = class_data.get('imports', '')
                    if isinstance(imports_val, list):
                        imports = "\n".join(imports_val)
                    elif isinstance(imports_val, str):
                        imports = imports_val
                    else:
                        imports = ""

                    package = class_data.get('package', '')

                    has_constructor = class_data.get('has_constructor', False)

                    # Get field data (compatible with Java parser and Solidity parser)
                    fields = []
                    for field in class_data.get('fields', []) or []:
                        # Java parser produces dicts with 'original_string'
                        if isinstance(field, dict):
                            original = field.get('original_string', None)
                            if original and original not in fields:
                                fields.append(original)
                        elif isinstance(field, str):
                            if field not in fields:
                                fields.append(field)
                    fields = "\n".join(fields)

                    # Will append from all constructors
                    c_deps = {}

                    # Get method data
                    methods = class_data.get('methods', []) or []
                    for method_data in methods:
                        m_sig = method_data.get('m_sig', '')
                        method_name = method_data.get('method_name', '')
                        source_code = method_data.get('source_code', '')
                        use_field = method_data.get('use_field', False)
                        parameters = method_data.get('parameters', '')
                        modifiers = method_data.get('modifiers', '')
                        if isinstance(modifiers, str) and 'public' in modifiers:
                            is_public = True
                        else:
                            is_public = False
                        is_constructor = method_data.get('is_constructor', False)
                        is_get_set = method_data.get('is_get_set', False)
                        m_deps = method_data.get('m_deps', {})

                        # Add dependencies from constructor
                        if is_constructor and isinstance(m_deps, dict):
                            for dep_class in m_deps:
                                if dep_class not in c_deps:
                                    c_deps[dep_class] = []
                                c_deps[dep_class].append(m_deps[dep_class])

                        # insert method data into table method (skip if already exists)
                        try:
                            exists = db.select("method", conditions={"project_name": project_name, "signature": m_sig})
                        except Exception:
                            exists = []
                        if exists and len(exists) > 0:
                            # already recorded this method, skip
                            continue
                        db.insert("method", row={"project_name": project_name,
                                                 "signature": m_sig,
                                                 "method_name": method_name,
                                                 "parameters": parameters,
                                                 "source_code": source_code,
                                                 "class_name": class_name,
                                                 "dependencies": str(m_deps),
                                                 "use_field": use_field,
                                                 "is_constructor": is_constructor,
                                                 "is_get_set": is_get_set,
                                                 "is_public": is_public})

                    # insert class data into table class (skip if already exists)
                    try:
                        class_exists = db.select("class", conditions={"project_name": project_name, "class_name": class_name})
                    except Exception:
                        class_exists = []
                    if class_exists and len(class_exists) > 0:
                        # already inserted; log and skip
                        print(class_name, "SKIPPED (already in DB)")
                    else:
                        db.insert("class", row={"project_name": project_name,
                                                "class_name": class_name,
                                                "class_path": class_path,
                                                "signature": c_sig,
                                                "super_class": super_class,
                                                "package": package,
                                                "imports": imports,
                                                "fields": fields,
                                                "has_constructor": has_constructor,
                                                "dependencies": str(c_deps)})
                        print(class_name, "FINISHED!")


if __name__ == '__main__':
    print("This action will alter the information in database.")
    confirm = input("Are you sure to parse the data? (y/n) ")
    if confirm == "y":
        parse_data("/Users/chenyi/Desktop/ChatTester/TestGPT_ASE/information/Lang")
    else:
        print("Canceled.")
