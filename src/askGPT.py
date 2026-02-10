import copy
import os.path
import time
import openai
import requests
from tools import *
from sol_runner import run_js_test
import random
import concurrent.futures
import javalang
import jinja2
import subprocess
from colorama import Fore, Style, init
from task import Task
import json
from openai import OpenAI

init()
# Create a jinja2 environment using absolute prompt directory
PROMPT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'prompt'))
env = jinja2.Environment(loader=jinja2.FileSystemLoader(PROMPT_DIR))



def ask_chatgpt(messages, save_path):
    """
    Send messages to GPT, and save its response.
    :param messages: The messages to send to OpenAI.
    :param save_path: The path to save the result.
    :return: [{"role":"user","content":"..."}]
    """
    # Send a request to OpenAI
    # Max prompt token exceeded, no need to send request.
    if get_messages_tokens(messages) > MAX_PROMPT_TOKENS:
        llm_elapsed_time = 0.0  # 无实际调用，耗时为0
        completion = {
            "choices": [
                {
                    "message": {
                        "role": "assistant",
                        "content": "Max prompt token exceeded, request aborted."
                    },
                    "finish_reason": "length"
                }
            ],
            "usage": {
                "prompt_tokens": get_messages_tokens(messages),
                "completion_tokens": 0,
                "total_tokens": get_messages_tokens(messages),
                "llm_elapsed_time_seconds": llm_elapsed_time  # 新增：兼容字段
            }
        }
        with open(save_path, "w", encoding="utf-8") as f:
            json.dump(completion, f, indent=2, ensure_ascii=False)
        return False


    client = OpenAI(
        api_key=random.choice(api_keys),
        base_url="https://yibuapi.com/v1"
    )

    # Retry 5 times when error occurs
    max_try = 5
    llm_start_time = time.time()
    while max_try:
        try:
            completion = client.chat.completions.create(messages=messages,
                                                      model=model,
                                                      temperature=temperature,
                                                      top_p=top_p,
                                                      frequency_penalty=frequency_penalty,
                                                      presence_penalty=presence_penalty)
            
            llm_end_time = time.time()
            llm_elapsed_time = round(llm_end_time - llm_start_time, 2)
            
            # 关键：将OpenAI的返回结果转为字典，并添加 llm_elapsed_time_seconds 字段（兼容llama结构）
            completion_dict = completion.model_dump()
            # 确保usage字段存在，若不存在则初始化
            if "usage" not in completion_dict:
                completion_dict["usage"] = {}
            # 新增：添加耗时统计字段（和llama完全一致）
            completion_dict["usage"]["llm_elapsed_time_seconds"] = llm_elapsed_time

            with open(save_path, "w") as f:
                json.dump(completion_dict, f, indent=2)
            return True
        except Exception as e:
            print(Fore.RED + str(e), Style.RESET_ALL)
            if "This model's maximum context length is 4097 tokens." in str(e):
                break
            time.sleep(10)
            # If rate limit reached we wait a random sleep time
            if "Rate limit reached" in str(e):
                sleep_time = random.randint(60, 120)
                time.sleep(sleep_time)
        max_try -= 1

    llm_end_time = time.time()
    llm_elapsed_time = round(llm_end_time - llm_start_time, 2)
    # 失败时的兼容返回结构
    completion_fail = {
        "choices": [
            {
                "message": {
                    "role": "assistant",
                    "content": "GPT request failed after 5 retries."
                },
                "finish_reason": "error"
            }
        ],
        "usage": {
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "llm_elapsed_time_seconds": llm_elapsed_time  # 失败时也保留该字段
        }
    }
    # 保存失败结果，避免后续读取文件时缺失字段
    with open(save_path, "w", encoding="utf-8") as f:
        json.dump(completion_fail, f, indent=2, ensure_ascii=False)
        


def ask_llama(messages, save_path):
    """Call Ollama, save raw response and normalized OpenAI-like completion.
    Returns True if a non-empty assistant content was produced; False otherwise.
    """
    # Save outgoing messages for debugging
    try:
        messages_debug_path = save_path + ".messages.json"
        os.makedirs(os.path.dirname(messages_debug_path), exist_ok=True)
        # NOTE: skip writing messages debug file to reduce churn. Ollama raw output
        # is saved separately as <save_path>.ollama_raw.json which we keep.
    except Exception:
        pass

    payload = {
        "model": LLAMA3_MODEL if 'LLAMA3_MODEL' in globals() and LLAMA3_MODEL else "qwen3-coder:30b-a3b-fp16",
        "messages": messages,
        "stream": False,
        "temperature": 0.5,
        "top_p": 1.0
    }

    llm_start_time = time.time()
    max_try = 5
    while max_try:
        try:
            print(Fore.CYAN + f"[ask_llama] Posting to Ollama -> {OLLAMA_URL} (save: {save_path})" + Style.RESET_ALL)
            resp = requests.post(OLLAMA_URL, json=payload, timeout=OLLAMA_TIMEOUT)
            resp.raise_for_status()
            result = resp.json()

            # 保存原始 Ollama 返回以便调试
            try:
                debug_path = save_path + ".ollama_raw.json"
                with open(debug_path, 'w', encoding='utf-8') as df:
                    json.dump(result, df, indent=2, ensure_ascii=False)
            except Exception:
                pass

            llm_end_time = time.time()
            llm_elapsed_time = round(llm_end_time - llm_start_time, 2)

            # 尝试从多种可能的返回结构中提取文本内容
            content = ""
            try:
                if isinstance(result, dict):
                    if "choices" in result and len(result["choices"]) > 0:
                        ch = result["choices"][0]
                        if isinstance(ch.get("message"), dict) and "content" in ch["message"]:
                            content = ch["message"]["content"]
                        elif "content" in ch:
                            content = ch["content"]
                    elif "output" in result and isinstance(result["output"], list) and len(result["output"]) > 0:
                        out = result["output"][0]
                        if isinstance(out, dict) and "content" in out:
                            content = out["content"]
                    elif "text" in result:
                        content = result["text"]
            except Exception:
                content = ""

            # Normalize to OpenAI-like structure
            completion = {
                "choices": [
                    {
                        "message": {"role": "assistant", "content": content},
                        "finish_reason": (result.get("choices")[0].get("finish_reason") if isinstance(result, dict) and result.get("choices") else "stop")
                    }
                ],
                "usage": {
                    "prompt_tokens": get_messages_tokens(messages),
                    "completion_tokens": len(content) // 4,
                    "total_tokens": get_messages_tokens(messages) + (len(content) // 4),
                    "llm_elapsed_time_seconds": llm_elapsed_time
                }
            }

            # Save normalized completion
            os.makedirs(os.path.dirname(save_path), exist_ok=True)
            with open(save_path, "w", encoding="utf-8") as f:
                json.dump(completion, f, indent=2, ensure_ascii=False)

            if not content or content.strip() == "":
                return False
            return True

        except requests.exceptions.ConnectionError:
            print(Fore.RED + f"Ollama连接失败：请检查地址({OLLAMA_URL})是否正确，Ollama服务是否启动" + Style.RESET_ALL)
            time.sleep(10)
        except requests.exceptions.Timeout:
            print(Fore.RED + f"Ollama请求超时（{OLLAMA_TIMEOUT}秒）" + Style.RESET_ALL)
            time.sleep(10)
        except requests.exceptions.HTTPError as e:
            print(Fore.RED + f"Ollama HTTP错误：{e}" + Style.RESET_ALL)
            break
        except Exception as e:
            print(Fore.RED + f"Ollama未知错误：{str(e)}" + Style.RESET_ALL)
            time.sleep(5)
        max_try -= 1

    # 重试完毕仍失败，写失败文件
    llm_end_time = time.time()
    llm_elapsed_time = round(llm_end_time - llm_start_time, 2)
    completion = {
        "choices": [{"message": {"role": "assistant", "content": "LLM request failed"}}],
        "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0, "llm_elapsed_time_seconds": llm_elapsed_time}
    }
    try:
        os.makedirs(os.path.dirname(save_path), exist_ok=True)
        with open(save_path, 'w', encoding='utf-8') as f:
            json.dump(completion, f, indent=2, ensure_ascii=False)
    except Exception:
        pass
    print(Fore.RED + f"Ollama重试{5}次失败，放弃请求" + Style.RESET_ALL)
    return False
 


def generate_prompt(template_name, context: dict):
    """
    Generate prompt via jinja2 engine
    :param template_name: the name of the prompt template
    :param context: the context to render the template
    :return:
    """
    # Load template
    template = env.get_template(template_name)
    prompt = template.render(context)

    return prompt


def load_context_file(context_file):
    if isinstance(context_file, str):
        with open(context_file, "r") as f:
            return json.load(f)
    return context_file


def generate_messages(template_name, context_file):
    """
    This function generates messages before asking GPT, using user and system templates.
    :param template_name: The template name of the user template.
    :param context_file: The context JSON file or dict to render the template.
    :return: A list of generated messages.
    """
    context = load_context_file(context_file)
    messages = []

    system_name = f"{template_name.split('.')[0]}_system.jinja2"
    system_path = os.path.join(PROMPT_DIR, system_name)
    if os.path.exists(system_path):
        system_message = generate_prompt(system_name, {})
        messages.append({"role": "system", "content": system_message})

    user_message = generate_prompt(template_name, context)
    messages.append({"role": "user", "content": user_message})

    return messages


def complete_code(code):
    """
    To complete the code
    :param code:
    :return:
    """

    # We delete the last incomplete test.
    code = code.split("@Test\n")
    code = "@Test\n".join(code[:-1]) + '}'
    return code


def process_error_message(error_message, allowed_tokens):
    """
    Process the error message
    :param error_message:
    :param allowed_tokens:
    :return:
    """
    if allowed_tokens <= 0:
        return ""
    while count_tokens(error_message) > allowed_tokens:
        if len(error_message) > 50:
            error_message = error_message[:-50]
        else:
            break
    return error_message


def if_code_is_valid(code) -> bool:
    """
    Check if the code is valid
    :param code:
    :return: True or False
    """
    if "{" not in code or "}" not in code:
        return False
    try:
        javalang.parse.parse(code)
        return True
    except Exception:
        return False


def syntactic_check(code):
    """
    Syntactic repair
    :param code:
    :return: has_syntactic_error, code
    """
    if is_syntactic_correct(code):
        return False, code
    else:
        stop_point = [";", "}", "{", " "]  # Stop point
        for idx in range(len(code) - 1, -1, -1):
            if code[idx] in stop_point:
                code = code[:idx + 1]
                break
        left_bracket = code.count("{")
        right_bracket = code.count("}")
        for idx in range(left_bracket - right_bracket):
            code += "}\n"

        if is_syntactic_correct(code):
            return True, code

        matches = list(re.finditer(r"(?<=\})[^\}]+(?=@)", code))
        if matches:
            code = code[:matches[-1].start() + 1]
            left_count = code.count("{")
            right_count = code.count("}")
            for _ in range(left_count - right_count):
                code += "\n}"
        if is_syntactic_correct(code):
            return True, code
        else:
            return True, ""


def is_syntactic_correct(code):
    """
    Check if the code is syntactically correct
    :param code:
    :return:
    """
    try:
        javalang.parse.parse(code)
        return True
    except Exception as e:
        return False


def extract_code(string):
    """
    Check if the string is valid code and extract it.
    :param string:
    :return: has_code, extracted_code, has_syntactic_error
    """
    # if the string is valid code, return True
    if is_syntactic_correct(string):
        return True, string, False

    has_code = False
    extracted_code = ""
    has_syntactic_error = False

    # Define regex pattern to match the code blocks
    pattern = r"```[java]*([\s\S]*?)```"

    # Find all matches in the text
    matches = re.findall(pattern, string)
    if matches:
        # Filter matches to only include ones that contain "@Test"
        filtered_matches = [match.strip() for match in matches if
                            "@Test" in match and "class" in match and "import" in match]
        if filtered_matches:
            for match in filtered_matches:
                has_syntactic_error, extracted_code = syntactic_check(match)
                if extracted_code != "":
                    has_code = True
                    break

    if not has_code:
        if "```java" in string:
            separate_string = string.split("```java")[1]
            if "@Test" in separate_string:
                has_syntactic_error, temp_code = syntactic_check(separate_string)
                if temp_code != "":
                    extracted_code = temp_code
                    has_code = True
        elif "```" in string:
            separate_strings = string.split("```")
            for separate_string in separate_strings:
                if "@Test" in separate_string:
                    has_syntactic_error, temp_code = syntactic_check(separate_string)
                    if temp_code != "":
                        extracted_code = temp_code
                        has_code = True
                        break
        else:  # Define boundary
            allowed = ["import", "packages", "", "@"]
            code_lines = string.split("\n")
            start, anchor, end = -1, -1, -1
            allowed_lines = [False for _ in range(len(code_lines))]
            left_brace = {x: 0 for x in range(len(code_lines))}
            right_brace = {x: 0 for x in range(len(code_lines))}
            for i, line in enumerate(code_lines):
                left_brace[i] += line.count("{")
                right_brace[i] += line.count("}")
                striped_line = line.strip()

                for allow_start in allowed:
                    if striped_line.startswith(allow_start):
                        allowed_lines[i] = True
                        break

                if re.search(r'public class .*Test', line) and anchor == -1:
                    anchor = i

            if anchor != -1:
                start = anchor
                while start:
                    if allowed_lines[start]:
                        start -= 1

                end = anchor
                left_sum, right_sum = 0, 0
                while end < len(code_lines):
                    left_sum += left_brace[end]
                    right_sum += right_brace[end]
                    if left_sum == right_sum and left_sum >= 1 and right_sum >= 1:
                        break
                    end += 1

                temp_code = "\n".join(code_lines[start:end + 1])
                has_syntactic_error, temp_code = syntactic_check(temp_code)
                if temp_code != "":
                    extracted_code = temp_code
                    has_code = True

    extracted_code = extracted_code.strip()
    return has_code, extracted_code, has_syntactic_error


def extract_and_run(input_string, output_path, class_name, method_id, test_num, project_name, package, class_path=None):
    """
    Extract the code and run it
    :param project_name:
    :param test_num:
    :param method_id:
    :param class_name:
    :param input_string:
    :param output_path:
    :return:
    """
    result = {}
    # If this is a Solidity-generated test (JS/ethers), extract JS code blocks (don't use Java extractor)
    # Normalize/resolve class_path: if provided but the file does not exist, attempt to find the .sol
    # that contains the contract `class_name` (handles contract name != filename).
    if class_path and isinstance(class_path, str) and class_path.endswith('.sol'):
        if not os.path.exists(class_path):
            try:
                from tools import find_sol_contract_file
                project_root = os.path.dirname(output_path)
                # climb up a few levels if needed to reach project root
                cand = find_sol_contract_file(project_root, class_name)
                if not cand:
                    # try workspace root
                    cand = find_sol_contract_file(os.getcwd(), class_name)
                if cand:
                    class_path = cand
            except Exception:
                pass
        # Try to extract ```javascript or ``` fenced code block
        code = ""
        m = re.search(r"```(?:javascript|js)?\n([\s\S]*?)```", input_string, re.IGNORECASE)
        if m:
            code = m.group(1).strip()
        else:
            # fallback: take entire input as code
            code = input_string.strip()
        result["has_code"] = bool(code)
        result["source_code"] = code
        result["has_syntactic_error"] = False
    else:
        # 1. Extract the code (Java pipeline)
        has_code, extracted_code, has_syntactic_error = extract_code(input_string)
        if not has_code:
            return False, True
        result["has_code"] = has_code
        result["source_code"] = extracted_code
        if package:
            result["source_code"] = repair_package(extracted_code, package)
        result["has_syntactic_error"] = has_syntactic_error
    # 2. Run the code
    temp_dir = os.path.join(os.path.dirname(output_path), "temp")
    if os.path.exists(temp_dir):
        shutil.rmtree(temp_dir)
    os.makedirs(temp_dir)

    # If this is a Solidity-generated test (JS/ethers), save it and mark as pending execution.
    if class_path and class_path.endswith('.sol'):
        # Use test_num (第几个 test) in filename: Class_MethodId_{test_index}_test.js
        safe_class = re.sub(r"[^0-9A-Za-z_]+", "_", class_name)
        test_filename = f"{safe_class}_{method_id}_{test_num}_test.js"
        test_file = os.path.join(temp_dir, test_filename)
        with open(test_file, "w", encoding="utf-8") as tf:
            tf.write(result["source_code"])

        # Save test file and immediately attempt to run it (with coverage)
        try:
            # run_js_test expects a project temp dir (we pass temp_dir)
            run_result = run_js_test(os.path.dirname(test_file), class_path, result["source_code"], test_filename=test_filename, run_coverage=True)
        except Exception as e:
            run_result = {"compile_error": str(e), "runtime_error": str(e), "coverage_html": False}

        # merge execution result into result dict
        result.update(run_result)

        # attach useful run logs if present in temp_dir
        extra_logs = {}
        try:
            candidates = [
                ('runner_stdout', os.path.join(temp_dir, 'web3_test.stdout.txt')),
                ('runner_stderr', os.path.join(temp_dir, 'web3_test.stderr.txt')),
                ('coverage_stdout', os.path.join(temp_dir, 'solidity_coverage.stdout.txt')),
                ('coverage_stderr', os.path.join(temp_dir, 'solidity_coverage.stderr.txt')),
                ('sol_run_log', os.path.join(temp_dir, 'sol_run.log')),
                ('ganache_stdout', os.path.join(temp_dir, 'ganache.stdout.log')),
                ('ganache_stderr', os.path.join(temp_dir, 'ganache.stderr.log')),
                ('mocha_stdout', os.path.join(temp_dir, 'mocha.stdout.log')),
                ('mocha_stderr', os.path.join(temp_dir, 'mocha.stderr.log')),
            ]
            for pname, ppath in candidates:
                if os.path.exists(ppath):
                    try:
                        with open(ppath, 'r', encoding='utf-8') as pf:
                            extra_logs[pname] = pf.read()
                    except Exception:
                        extra_logs[pname] = None
        except Exception:
            extra_logs = {}

        if extra_logs:
            result.setdefault('run_logs', {}).update(extra_logs)

        # determine pass/fatal flags
        test_passed = False
        fatal_error = False
        if result.get('coverage_html') or result.get('coverage_xml'):
            test_passed = True
        else:
            # if no coverage, treat as pass when no compile/runtime errors
            if not result.get('compile_error') and not result.get('runtime_error'):
                test_passed = True
        # fatal when npm install or coverage runner had fatal exceptions
        if result.get('npm_install_exception') or result.get('coverage_exception'):
            fatal_error = True

        # Save merged result and return
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2, ensure_ascii=False)

        return test_passed, fatal_error

    # run test for Java pipeline
    export_method_test_case(os.path.abspath(temp_dir), class_name, method_id, test_num,
                            change_class_name(result["source_code"], class_name, method_id, test_num))

    # run test
    response_dir = os.path.abspath(os.path.dirname(output_path))
    target_dir = os.path.abspath(project_dir)
    Task.test(response_dir, target_dir)

    # 3. Read the result
    if "compile_error.txt" in os.listdir(temp_dir):
        with open(os.path.join(temp_dir, "compile_error.txt"), "r") as f:
            result["compile_error"] = f.read()

    if "runtime_error.txt" in os.listdir(temp_dir):
        with open(os.path.join(temp_dir, "runtime_error.txt"), "r") as f:
            result["runtime_error"] = f.read()
    if "coverage.html" in os.listdir(temp_dir):
        result["coverage_html"] = True
    if "coverage.xml" in os.listdir(temp_dir):
        result["coverage_xml"] = True

    test_passed = False
    if "coverage_xml" in result or "coverage_html" in result:
        test_passed = True

    # 4. Save the result
    with open(output_path, "w") as f:
        json.dump(result, f)

    return test_passed, False


def remain_prompt_tokens(messages):
    return MAX_PROMPT_TOKENS - get_messages_tokens(messages)


def whole_process(test_num, base_name, base_dir, repair, submits, total):
    """
    Multiprocess version of start_generation
    :param test_num:
    :param base_name:
    :param base_dir:
    :param repair:
    :param submits:
    :param total:
    :return:
    """
    process_start_time = time.time()
    progress = '[' + str(submits) + ' / ' + str(total) + ']'
    # Create subdirectories for each test
    save_dir = os.path.join(base_dir, str(test_num))
    if not os.path.exists(save_dir):
        os.makedirs(save_dir)
    run_temp_dir = os.path.join(save_dir, "runtemp")

    steps, rounds = 0, 0
    method_id, project_name, class_name, method_name = parse_file_name(base_name)

    token_stats = {
        "total_prompt_tokens": 0,
        "total_completion_tokens": 0,
        "total_tokens": 0,
        "rounds_token_stats": {}
    }

    time_stats = {
        "process_start_time": process_start_time,
        "process_end_time": 0,
        "total_elapsed_time_seconds": 0,
        "rounds_time_stats": {}  # 记录每一轮的耗时
    }

    # 1. Get method data
    with open(get_dataset_path(method_id, project_name, class_name, method_name, "raw"), "r") as f:
        raw_data = json.load(f)

    # Detect Solidity by presence of class_path ending with .sol in raw data
    try:
        is_solidity = raw_data.get("class_path", "").endswith('.sol')
    except Exception:
        is_solidity = False

    package = raw_data["package"]
    imports = raw_data["imports"]

    # 2. Get data from direction_1 as well as direction_3
    with open(get_dataset_path(method_id, project_name, class_name, method_name, 1), "r") as f:
        context_d_1 = json.load(f)
    with open(get_dataset_path(method_id, project_name, class_name, method_name, 3), "r") as f:
        context_d_3 = json.load(f)

    def _remove_imports_context(strings):
        if imports:
            strings = strings.replace(imports, "")
        if package:
            strings = strings.replace(package, "")
        strings = strings.strip()
        return strings

    try:
        while rounds < max_rounds:
            print(f"【迭代调试】rounds={rounds}, max_rounds={max_rounds}, repair={repair}")
            print(f"【迭代调试】compile_error存在：{'compile_error' in last_round_result if 'last_round_result' in locals() else 'N/A'}")
            print(f"【迭代调试】runtime_error存在：{'runtime_error' in last_round_result if 'last_round_result' in locals() else 'N/A'}")
            print(f"【迭代调试】test_passed={test_passed if 'test_passed' in locals() else 'N/A'}, fatal_error={fatal_error if 'fatal_error' in locals() else 'N/A'}")
            
            round_start_time = time.time()
            round_token_stats = {
                "prompt_tokens": 0,
                "completion_tokens": 0,
                "total_tokens": 0
            }

            # 1. Ask GPT
            steps += 1
            rounds += 1
            print(progress, method_id, "test_" + str(test_num), "Asking qwen..", "rounds", rounds)
            gpt_file_name = os.path.join(save_dir, str(steps) + "_GPT_" + str(rounds) + ".json")
            # Need to generate new messages
            if rounds != 1:
                last_round_result = get_latest_file(save_dir)
                if not last_round_result or not os.path.exists(last_round_result):
                    print(progress, Fore.RED + method_id, "No previous round result found, aborting iteration" + Style.RESET_ALL)
                    break
                with open(last_round_result, "r") as f:
                    last_round_result = json.load(f)
                last_raw = get_latest_file(save_dir, suffix="raw")
                if not last_raw or not os.path.exists(last_raw):
                    print(progress, Fore.RED + method_id, "No previous raw result found, aborting iteration" + Style.RESET_ALL)
                    break
                with open(last_raw, "r") as f:
                    last_raw = json.load(f)

                # Prepare the error message
                context = {"class_name": context_d_1["class_name"], "method_name": context_d_1["focal_method"],
                           "unit_test": last_raw["source_code"], "method_code": context_d_1["information"]}
                # Required, cannot truncate

                # Adaptive generate error message
                if is_solidity:
                    messages = generate_messages('sol_error.jinja2', context)
                else:
                    messages = generate_messages(TEMPLATE_ERROR, context)
                allow_tokens = remain_prompt_tokens(messages)
                if allow_tokens < MIN_ERROR_TOKENS:
                    context["method_code"] = _remove_imports_context(context["method_code"])
                    messages = generate_messages(TEMPLATE_ERROR, context)
                    allow_tokens = remain_prompt_tokens(messages)
                if allow_tokens < MIN_ERROR_TOKENS:
                    context["method_code"] = context_d_3["full_fm"]
                    messages = generate_messages(TEMPLATE_ERROR, context)
                    allow_tokens = remain_prompt_tokens(messages)
                if allow_tokens < MIN_ERROR_TOKENS:
                    context["method_code"] = _remove_imports_context(context_d_3["full_fm"])
                    messages = generate_messages(TEMPLATE_ERROR, context)
                    allow_tokens = remain_prompt_tokens(messages)
                if allow_tokens >= MIN_ERROR_TOKENS:
                    if "compile_error" in last_round_result:
                        context["error_type"] = "compiling"
                        error_mes = process_error_message(last_round_result["compile_error"], allow_tokens)
                        context["error_message"] = error_mes
                    if "runtime_error" in last_round_result:
                        context["error_type"] = "running"
                        error_mes = process_error_message(last_round_result["runtime_error"], allow_tokens)
                        context["error_message"] = error_mes
                else:
                    print(progress, Fore.RED + method_id, "Tokens not enough, test fatal error...",
                          Style.RESET_ALL)  # Fatal error
                    break
                # if "compile_error" not in last_round_result and "runtime_error" not in last_round_result:
                #     print(progress, Fore.RED + method_id, "Timeout error, test fatal error...", Style.RESET_ALL)
                #     break
                has_compile_error = "compile_error" in last_round_result and last_round_result["compile_error"].strip() != ""
                has_runtime_error = "runtime_error" in last_round_result and last_round_result["runtime_error"].strip() != ""
                if not has_compile_error and not has_runtime_error:
                    print(progress, Fore.RED + method_id, "Timeout error, test fatal error...", Style.RESET_ALL)
                    break
                messages = generate_messages(TEMPLATE_ERROR, context)
                # print('-------------------')
                # print(context["error_message"])
            else:  # Direction_1 or Direction_3
                if not context_d_3["c_deps"] and not context_d_3["m_deps"]:  # No dependencies d_1
                    context = copy.deepcopy(context_d_1)
                    if is_solidity:
                        messages = generate_messages('sol_no_deps.jinja2', context)
                    else:
                        messages = generate_messages(TEMPLATE_NO_DEPS, context)
                    if remain_prompt_tokens(messages) < 0:  # Truncate information
                        context["information"] = _remove_imports_context(context["information"])
                        messages = generate_messages(TEMPLATE_NO_DEPS, context)
                        if remain_prompt_tokens(messages) < 0:  # Failed generating messages
                            messages = []
                else:  # Has dependencies d_3
                    context = copy.deepcopy(context_d_3)
                    if is_solidity:
                        messages = generate_messages('sol_with_deps.jinja2', context)
                    else:
                        messages = generate_messages(TEMPLATE_WITH_DEPS, context)
                    if remain_prompt_tokens(messages) < 0:  # Need Truncate information
                        context["full_fm"] = _remove_imports_context(context["full_fm"])
                        messages = generate_messages(TEMPLATE_WITH_DEPS, context)
                        if remain_prompt_tokens(messages) < 0:  # Failed generating messages
                            messages = []

                if not messages:  # Turn to minimum messages
                    context = copy.deepcopy(context_d_1)  # use direction 1 as template
                    context["information"] = context_d_3["full_fm"]  # use full_fm d_3 as context
                    messages = generate_messages(TEMPLATE_NO_DEPS, context)
                    if remain_prompt_tokens(messages) < 0:
                        context["information"] = _remove_imports_context(context["information"])
                        messages = generate_messages(TEMPLATE_NO_DEPS, context)  # !! MINIMUM MESSAGES!!
                        if remain_prompt_tokens(messages) < 0:  # Failed generating messages
                            print(progress, Fore.RED + "Tokens not enough, test fatal error...", Style.RESET_ALL)
                            break
                # print(Fore.BLUE, messages[1]['content'], Style.RESET_ALL)

            # NOTE: skip saving pre_messages JSON to reduce generated debug files.
            # The raw Ollama response is saved at `<gpt_file_name>.ollama_raw.json` and
            # the normalized completion is saved to `gpt_file_name` itself.

            # status = ask_chatgpt(messages, gpt_file_name)
            status = ask_llama(messages, gpt_file_name)
            if not status:
                print(progress, Fore.RED + 'OpenAI Fail processing messages', Style.RESET_ALL)
                round_end_time = time.time()
                time_stats["rounds_time_stats"][f"round_{rounds}"] = round(round_end_time - round_start_time, 2)
                break

            with open(gpt_file_name, "r") as f:
                gpt_result = json.load(f)

            # 统计本轮Token
            round_token_stats["prompt_tokens"] = gpt_result["usage"]["prompt_tokens"]
            round_token_stats["completion_tokens"] = gpt_result["usage"]["completion_tokens"]
            round_token_stats["total_tokens"] = gpt_result["usage"]["total_tokens"]
            
            # 更新总Token统计
            token_stats["total_prompt_tokens"] += round_token_stats["prompt_tokens"]
            token_stats["total_completion_tokens"] += round_token_stats["completion_tokens"]
            token_stats["total_tokens"] += round_token_stats["total_tokens"]
            token_stats["rounds_token_stats"][f"round_{rounds}"] = round_token_stats
            
            # 2. Extract information from GPT, and RUN save the result
            steps += 1

            raw_file_name = os.path.join(save_dir, str(steps) + "_raw_" + str(rounds) + ".json")

            # extract the test and save the result in raw_file_name
            input_string = gpt_result["choices"][0]['message']["content"]
            # Pass class_path to allow solidity runner path detection
            class_path = raw_data.get("class_path", None)
            test_passed, fatal_error = extract_and_run(input_string, raw_file_name, class_name, method_id, test_num,
                                                       project_name,
                                                       package, class_path=class_path)

            # 新增：更新raw_file的结果，添加本轮LLM耗时
            if os.path.exists(raw_file_name):
                with open(raw_file_name, "r+", encoding="utf-8") as f:
                    raw_result = json.load(f)
                    # 从GPT文件中读取LLM耗时
                    llm_time = gpt_result["usage"]["llm_elapsed_time_seconds"]
                    # 补充Token统计
                    raw_result["prompt_tokens"] = gpt_result["usage"]["prompt_tokens"]
                    raw_result["completion_tokens"] = gpt_result["usage"]["completion_tokens"]
                    raw_result["total_tokens"] = gpt_result["usage"]["total_tokens"]
                    raw_result["llm_elapsed_time_seconds"] = llm_time
                    f.seek(0)
                    json.dump(raw_result, f, indent=2, ensure_ascii=False)
                    f.truncate()

            if test_passed:
                print(progress, Fore.GREEN + method_id, "test_" + str(test_num), "steps", steps, "rounds", rounds,
                      "test passed",
                      Style.RESET_ALL)
                # 新增：记录本轮耗时（成功）
                round_end_time = time.time()
                time_stats["rounds_time_stats"][f"round_{rounds}"] = round(round_end_time - round_start_time, 2)
                break

            if not os.path.exists(raw_file_name):
                print(progress, Fore.RED + method_id, "test_" + str(test_num), "steps", steps, "rounds", rounds,
                      "no code in raw result", Style.RESET_ALL)
                # 新增：记录本轮耗时（无代码）
                round_end_time = time.time()
                time_stats["rounds_time_stats"][f"round_{rounds}"] = round(round_end_time - round_start_time, 2)
                break

            # Open up the raw result: prefer the raw file we just wrote (raw_file_name).
            latest_raw_path = raw_file_name if os.path.exists(raw_file_name) else get_latest_file(save_dir, suffix="raw")
            if not latest_raw_path or not os.path.exists(latest_raw_path):
                print(progress, Fore.RED + method_id, "No raw result file found after extraction, aborting iteration" + Style.RESET_ALL)
                break
            with open(latest_raw_path, "r") as f:
                raw_result = json.load(f)

            # 4. Start imports Repair
            steps += 1
            # print(progress, method_id, "test_" + str(test_num), "Fixing imports", "rounds", rounds)
            imports_file_name = os.path.join(save_dir, str(steps) + "_imports_" + str(rounds) + ".json")
            # run imports repair
            source_code = raw_result["source_code"]
            source_code = repair_imports(source_code, imports)
            test_passed, fatal_error = extract_and_run(source_code, imports_file_name, class_name, method_id, test_num,
                                                       project_name,
                                                       package, class_path=class_path)
            
            # 新增：更新imports_file的结果，添加修复耗时和Token统计
            if os.path.exists(imports_file_name):
                with open(imports_file_name, "r+", encoding="utf-8") as f:
                    imports_result = json.load(f)
                    # 计算修复耗时（从本轮开始到现在）
                    repair_end_time = time.time()
                    repair_elapsed = round(repair_end_time - round_start_time, 2)
                    # 新增：从raw_file读取Token信息并写入imports_file
                    with open(raw_file_name, "r", encoding="utf-8") as rf:
                        raw_result = json.load(rf)
                    imports_result["prompt_tokens"] = raw_result["prompt_tokens"]
                    imports_result["completion_tokens"] = raw_result["completion_tokens"]
                    imports_result["total_tokens"] = raw_result["total_tokens"]
                    imports_result["llm_elapsed_time_seconds"] = raw_result["llm_elapsed_time_seconds"]
                    imports_result["repair_elapsed_time_seconds"] = repair_elapsed
                    imports_result["round_total_time_seconds"] = repair_elapsed
                    f.seek(0)
                    json.dump(imports_result, f, indent=2, ensure_ascii=False)
                    f.truncate()

            # If this is a solidity test, try to execute JS test using sol_runner
            try:
                if class_path and str(class_path).endswith('.sol'):
                    # run last raw generated file's source_code
                    with open(raw_file_name, 'r', encoding='utf-8') as rf:
                        rawr = json.load(rf)
                        test_code = rawr.get('source_code', '')
                    # determine expected test_filename from earlier naming
                    safe_class = re.sub(r"[^0-9A-Za-z_]+", "_", class_name)
                    test_filename = f"{safe_class}_{method_id}_{test_num}_test.js"
                    run_result = run_js_test(os.path.dirname(raw_file_name), class_path, test_code, test_filename=test_filename, run_coverage=True)
                    # merge run_result into imports_result file
                    if os.path.exists(imports_file_name):
                        # also attach run logs (if present) from the temp dir for repair prompts
                        temp_dir_for_run = os.path.dirname(raw_file_name)
                        extra_logs = {}
                        try:
                            candidates = [
                                ('runner_stdout', os.path.join(temp_dir_for_run, 'web3_test.stdout.txt')),
                                ('runner_stderr', os.path.join(temp_dir_for_run, 'web3_test.stderr.txt')),
                                ('hardhat_stdout', os.path.join(temp_dir_for_run, 'hardhat_test.stdout.txt')),
                                ('hardhat_stderr', os.path.join(temp_dir_for_run, 'hardhat_test.stderr.txt')),
                                ('coverage_stdout', os.path.join(temp_dir_for_run, 'solidity_coverage.stdout.txt')),
                                ('coverage_stderr', os.path.join(temp_dir_for_run, 'solidity_coverage.stderr.txt')),
                                ('sol_run_log', os.path.join(temp_dir_for_run, 'sol_run.log')),
                                ('ganache_stdout', os.path.join(temp_dir_for_run, 'ganache.stdout.log')),
                                ('ganache_stderr', os.path.join(temp_dir_for_run, 'ganache.stderr.log')),
                                ('mocha_stdout', os.path.join(temp_dir_for_run, 'mocha.stdout.log')),
                                ('mocha_stderr', os.path.join(temp_dir_for_run, 'mocha.stderr.log')),
                            ]
                            for pname, ppath in candidates:
                                if os.path.exists(ppath):
                                    try:
                                        with open(ppath, 'r', encoding='utf-8') as pf:
                                            extra_logs[pname] = pf.read()
                                    except Exception:
                                        extra_logs[pname] = None
                        except Exception:
                            extra_logs = {}

                        with open(imports_file_name, 'r+', encoding='utf-8') as f:
                            cur = json.load(f)
                            cur.update(run_result)
                            # attach extra logs under a dedicated key
                            if extra_logs:
                                cur.setdefault('run_logs', {}).update(extra_logs)
                            f.seek(0)
                            json.dump(cur, f, indent=2, ensure_ascii=False)
                            f.truncate()
                    # if coverage found, mark test_passed
                    if run_result.get('coverage_html') or run_result.get('coverage_xml'):
                        test_passed = True
                    # If compile error and repair flag is enabled, try simple static repairs on the saved test
                    if not test_passed and repair and run_result.get('compile_error'):
                        try:
                            # locate saved test in save_dir/temp
                            temp_dir_for_test = os.path.join(save_dir, 'temp')
                            saved_test_path = os.path.join(temp_dir_for_test, test_filename)
                            # simple static repair attempts (max 2)
                            for attempt in range(2):
                                # run node --check on saved test
                                try:
                                    p = subprocess.run(["node", "--check", saved_test_path], capture_output=True, text=True, timeout=20)
                                    if p.returncode == 0:
                                        # syntax ok, run full hardhat via run_js_test
                                        run_result = run_js_test(os.path.dirname(raw_file_name), class_path, test_code, test_filename=test_filename, run_coverage=True)
                                        # merge into imports file
                                        if os.path.exists(imports_file_name):
                                            temp_dir_for_run = os.path.dirname(raw_file_name)
                                            extra_logs = {}
                                            try:
                                                try:
                                                    candidates = [
                                                        ('runner_stdout', os.path.join(temp_dir_for_run, 'web3_test.stdout.txt')),
                                                        ('runner_stderr', os.path.join(temp_dir_for_run, 'web3_test.stderr.txt')),
                                                        ('hardhat_stdout', os.path.join(temp_dir_for_run, 'hardhat_test.stdout.txt')),
                                                        ('hardhat_stderr', os.path.join(temp_dir_for_run, 'hardhat_test.stderr.txt')),
                                                        ('coverage_stdout', os.path.join(temp_dir_for_run, 'solidity_coverage.stdout.txt')),
                                                        ('coverage_stderr', os.path.join(temp_dir_for_run, 'solidity_coverage.stderr.txt')),
                                                        ('sol_run_log', os.path.join(temp_dir_for_run, 'sol_run.log')),
                                                        ('ganache_stdout', os.path.join(temp_dir_for_run, 'ganache.stdout.log')),
                                                        ('ganache_stderr', os.path.join(temp_dir_for_run, 'ganache.stderr.log')),
                                                        ('mocha_stdout', os.path.join(temp_dir_for_run, 'mocha.stdout.log')),
                                                        ('mocha_stderr', os.path.join(temp_dir_for_run, 'mocha.stderr.log')),
                                                    ]
                                                    for pname, ppath in candidates:
                                                        if os.path.exists(ppath):
                                                            try:
                                                                with open(ppath, 'r', encoding='utf-8') as pf:
                                                                    extra_logs[pname] = pf.read()
                                                            except Exception:
                                                                extra_logs[pname] = None
                                                except Exception:
                                                    extra_logs = {}
                                            except Exception:
                                                extra_logs = {}

                                            with open(imports_file_name, 'r+', encoding='utf-8') as f:
                                                cur = json.load(f)
                                                cur.update(run_result)
                                                if extra_logs:
                                                    cur.setdefault('run_logs', {}).update(extra_logs)
                                                f.seek(0)
                                                json.dump(cur, f, indent=2, ensure_ascii=False)
                                                f.truncate()
                                        if run_result.get('coverage_html') or run_result.get('coverage_xml'):
                                            test_passed = True
                                        break
                                except Exception:
                                    pass

                                # attempt simple cleanup on the test source
                                try:
                                    if os.path.exists(saved_test_path):
                                        with open(saved_test_path, 'r', encoding='utf-8') as sf:
                                            src = sf.read()
                                        # remove fenced code markers
                                        src = re.sub(r"^```(?:javascript|js)?\n|```$", "", src, flags=re.IGNORECASE)
                                        # normalize CRLF
                                        src = src.replace('\r\n', '\n')
                                        # remove non-printable control chars
                                        src = ''.join(ch for ch in src if (ord(ch) >= 32 or ch in ('\n','\t')))
                                        # balance simple braces by adding missing closing braces
                                        left = src.count('{')
                                        right = src.count('}')
                                        if left > right:
                                            src = src + ('\n' + '}' * (left - right))
                                        with open(saved_test_path, 'w', encoding='utf-8') as sf:
                                            sf.write(src)
                                except Exception:
                                    pass
                        except Exception as e:
                            print(Fore.YELLOW + f"Static repair step failed: {e}" + Style.RESET_ALL)
            except Exception as e:
                print(Fore.RED + f"Solidity run error: {e}" + Style.RESET_ALL)
                    
            if test_passed:
                print(progress, Fore.GREEN + method_id, "test_" + str(test_num), "steps", steps, "rounds", rounds,
                      "test passed",
                      Style.RESET_ALL)
                # 新增：记录本轮耗时（修复后成功）
                round_end_time = time.time()
                time_stats["rounds_time_stats"][f"round_{rounds}"] = round(round_end_time - round_start_time, 2)
                break
            if fatal_error:
                print(progress, Fore.RED + method_id, "test_" + str(test_num), "steps", steps, "rounds", rounds,
                      "fatal error",
                      Style.RESET_ALL)
                # 新增：记录本轮耗时（致命错误）
                round_end_time = time.time()
                time_stats["rounds_time_stats"][f"round_{rounds}"] = round(round_end_time - round_start_time, 2)
                break

            print(progress, Fore.YELLOW + method_id, "test_" + str(test_num), "Test failed, fixing...", "rounds",
                  rounds,
                  Style.RESET_ALL)
            # 新增：记录本轮耗时（修复中）
            round_end_time = time.time()
            time_stats["rounds_time_stats"][f"round_{rounds}"] = round(round_end_time - round_start_time, 2)

            if not repair:  # If we do not want to repair the code, we don't need to second round
                break
    except Exception as e:
        print(progress, Fore.RED + str(e), Style.RESET_ALL)
    finally:
        # 新增：计算单个测试用例总耗时，保存时间统计文件
        process_end_time = time.time()
        time_stats["process_end_time"] = process_end_time
        time_stats["total_elapsed_time_seconds"] = round(process_end_time - process_start_time, 2)
        
        # 保存时间统计到JSON文件
        time_stats_path = os.path.join(save_dir, "time_stats.json")
        with open(time_stats_path, "w", encoding="utf-8") as f:
            json.dump(time_stats, f, indent=2, ensure_ascii=False)
            
        print(progress, Fore.BLUE + method_id, "test_" + str(test_num), 
              f"总耗时：{time_stats['total_elapsed_time_seconds']}秒 | "
              f"总Token：{token_stats['total_tokens']} (Prompt: {token_stats['total_prompt_tokens']}, Completion: {token_stats['total_completion_tokens']})", 
              Style.RESET_ALL)

    if os.path.exists(run_temp_dir):
        run_temp_dir = os.path.abspath(run_temp_dir)
        shutil.rmtree(run_temp_dir)

    return token_stats


def start_whole_process(source_dir, result_path, multiprocess=False, repair=True):
    """
    Start repair process
    :param repair:  Whether to repair the code
    :param multiprocess: Whether to use multiprocess
    :param source_dir: The directory of the dataset or scoped dataset.
    :return:
    """
    # 新增：记录全局开始时间
    global_start_time = time.time()

    # 新增：全局Token统计
    global_token_stats = {
        "total_prompt_tokens": 0,
        "total_completion_tokens": 0,
        "total_tokens": 0,
        "task_token_stats": []
    }

    futures = []  # 初始化进程池任务列表
    token_results = []  # 初始化Token统计结果列表

    # Get a list of dataset method raw files only (avoid duplicates from d1/d3/raw)
    # If source_dir is a direction_x folder, use sibling raw_data directory
    base_name = os.path.basename(source_dir)
    if base_name.startswith('direction_'):
        parent = os.path.dirname(source_dir)
        raw_search_dir = os.path.join(parent, 'raw_data') if os.path.isdir(os.path.join(parent, 'raw_data')) else source_dir
    else:
        raw_search_dir = os.path.join(source_dir, "raw_data") if os.path.isdir(os.path.join(source_dir, "raw_data")) else source_dir
    file_paths = []
    for root, dirs, files in os.walk(raw_search_dir):
        for file in files:
            # Consider raw files and also tolerate filenames ending with raw.json
            if file.endswith("%raw.json") or file.endswith("_raw.json") or file.endswith("raw.json"):
                file_paths.append(os.path.join(root, file))

    # Deduplicate by method_id extracted from filename to avoid processing same method multiple times
    unique_paths = {}
    for fp in file_paths:
        try:
            base = os.path.basename(fp)
            m_id, _, _, _ = parse_file_name(base)
            # prefer raw files located under raw_data or filenames explicitly containing '%raw' or '_raw'
            prefer = ('%raw.json' in base) or ('_raw.json' in base) or ('raw.json' in base and '/raw_data/' in fp)
            if m_id not in unique_paths:
                unique_paths[m_id] = fp
            else:
                # if current is preferred and existing is not, replace
                existing = unique_paths[m_id]
                if prefer and not (('%raw.json' in os.path.basename(existing)) or ('_raw.json' in os.path.basename(existing))):
                    unique_paths[m_id] = fp
        except Exception:
            # if parsing fails, keep the original path
            unique_paths[fp] = fp

    file_paths = list(unique_paths.values())

    submits = 0
    total = len(file_paths) * test_number

    if multiprocess:
        print("Multi process executing!")
        # Create a process pool with maximum of process_number
        with concurrent.futures.ProcessPoolExecutor(max_workers=process_number) as executor:
            for idx, file_path in enumerate(file_paths):
                _, base_name = os.path.split(file_path)
                base_dir = os.path.join(result_path, base_name.split(".json")[0])
                for test_num in range(1, test_number + 1):
                    submits += 1
                    future = executor.submit(whole_process, test_num, base_name, base_dir, repair, submits, total)
                    futures.append(future)
            
            # 收集所有任务的Token统计结果
            for future in concurrent.futures.as_completed(futures):
                try:
                    token_stats = future.result()
                    if token_stats:
                        token_results.append(token_stats)
                except Exception as e:
                    print(Fore.RED + f"任务执行出错: {e}" + Style.RESET_ALL)
        print("Main process executing!")
    else:
        print("Single process executing!")
        for idx, file_path in enumerate(file_paths):
            _, base_name = os.path.split(file_path)
            base_dir = os.path.join(result_path, base_name.split(".json")[0])
            for test_num in range(1, test_number + 1):
                submits += 1
                token_stats = whole_process(test_num, base_name, base_dir, repair, submits, total)
                if token_stats:
                    token_results.append(token_stats)

    # 汇总全局Token统计
    for token_stats in token_results:
        global_token_stats["total_prompt_tokens"] += token_stats["total_prompt_tokens"]
        global_token_stats["total_completion_tokens"] += token_stats["total_completion_tokens"]
        global_token_stats["total_tokens"] += token_stats["total_tokens"]
        global_token_stats["task_token_stats"].append(token_stats)

    # 新增：计算全局总耗时并输出
    global_end_time = time.time()
    global_elapsed_time = round(global_end_time - global_start_time, 2)
    global_time_stats = {
        "global_start_time": global_start_time,
        "global_end_time": global_end_time,
        "global_total_elapsed_time_seconds": global_elapsed_time,
        "total_tasks": total,
        "completed_tasks": submits,
        "avg_task_time_seconds": round(global_elapsed_time / submits, 2) if submits > 0 else 0
    }

    # 合并全局时间和Token统计
    global_stats = {
        "time_stats": global_time_stats,
        "token_stats": global_token_stats,
        "avg_tokens_per_task": round(global_token_stats["total_tokens"] / submits, 2) if submits > 0 else 0,
        "avg_prompt_tokens_per_task": round(global_token_stats["total_prompt_tokens"] / submits, 2) if submits > 0 else 0,
        "avg_completion_tokens_per_task": round(global_token_stats["total_completion_tokens"] / submits, 2) if submits > 0 else 0
    }


    global_stats_path = os.path.join(result_path, "global_stats.json")
    # 保存全局统计（合并时间和Token）
    with open(global_stats_path, "w", encoding="utf-8") as f:
        json.dump(global_stats, f, indent=2, ensure_ascii=False)

    
    print(Fore.MAGENTA + f"\n===== 全局统计 =====")
    print(f"总任务数：{total}")
    print(f"已完成任务数：{submits}")
    print(f"全局总耗时：{global_elapsed_time}秒")
    print(f"平均每个任务耗时：{global_time_stats['avg_task_time_seconds']}秒")
    print(f"\n=== Token 统计 ===")
    print(f"总Prompt Tokens：{global_token_stats['total_prompt_tokens']}")
    print(f"总Completion Tokens：{global_token_stats['total_completion_tokens']}")
    print(f"总Tokens：{global_token_stats['total_tokens']}")
    print(f"平均每个任务Token：{global_stats['avg_tokens_per_task']}")
    print(f"平均每个任务Prompt Token：{global_stats['avg_prompt_tokens_per_task']}")
    print(f"平均每个任务Completion Token：{global_stats['avg_completion_tokens_per_task']}")
    print(f"\n全局统计已保存到：{global_stats_path}")
    print("=======================" + Style.RESET_ALL)
