import os
import shutil
import time
import json
from tools import *
from database import *
from parse_data import parse_data
from export_data import export_data
from scope_test import start_generation
from parse_xml import result_analysis
from task import Task


def clear_dataset():
    """
    Clear the dataset folder.
    :return: None
    """
    # Delete the dataset folder
    if os.path.exists(dataset_dir):
        shutil.rmtree(dataset_dir)

# 定义进度记录文件
defect_name = os.path.basename(os.path.normpath(project_dir))
progress_file = f"/home/chenlu/ChatUniTest_Solidity2/results_batch/{defect_name}/progress.json"

def save_progress(progress_file, step, status):
    """保存进度：独立函数，避免路径依赖"""
    progress_dir = os.path.dirname(progress_file)
    if not os.path.exists(progress_dir):
        os.makedirs(progress_dir)
    progress = {}
    if os.path.exists(progress_file):
        with open(progress_file, 'r') as f:
            progress = json.load(f)
    progress[step] = status
    with open(progress_file, 'w') as f:
        json.dump(progress, f, indent=2)





def run():
    """
    Generate the test cases with one-click.
    :return: None
    """
    print("\n📌 第一步：数据库初始化与调试")
    # Delete history data
    print("\n📌 第二步：清空历史数据")
    drop_table()

    # Create the table
    create_table()
    # ========== 第一步：初始化路径和进度文件 ==========
    project_name = os.path.basename(os.path.normpath(project_dir))
    defect_result_dir = f"/home/chenlu/ChatUniTest_Solidity2/results_batch/{project_name}"
    progress_file = f"{defect_result_dir}/progress.json"
    
    progress = {}  # 先定义默认值，避免未定义报错
    if os.path.exists(progress_file):
        with open(progress_file, 'r') as f:
            progress = json.load(f)  # 文件存在时覆盖默认值
    if 'parse' in progress:
        progress.pop('parse', None)

    # ========== 第二步：原有核心逻辑 + 断点续跑 ==========
    # 1. 解析项目（断点续跑：未完成才执行）
    if progress.get("parse") != "success":
        print("📌 开始解析项目...")
        info_path = Task.parse(project_dir)
        parse_data(info_path)  # 解析后入库
        save_progress(progress_file, "parse", "success")
        print("✅ 解析步骤完成")
    else:
        print("⚠️ 解析步骤已完成，跳过！")
        info_path = None

    # 2. 导出数据（断点续跑：未完成才执行）
    if progress.get("export") != "success":  # 现在progress一定有定义
        print("📌 开始导出数据...")
        export_data()
        save_progress(progress_file, "export", "success")
        print("✅ 导出步骤完成")
    else:
        print("⚠️ 导出步骤已完成，跳过！")

    # === 复制生成的 .js 测试文件 到 project_dir/test ===
    def copy_generated_js_tests(results_root: str, project_name: str, dest_test_dir: str) -> int:
        """
        从 results_root 中搜索与 project_name 相关的 .js 测试文件，复制到 dest_test_dir。
        跳过内容中包含 'Migrations' 或 'Migrations.sol' 的测试文件，且不覆盖已存在同名文件。
        返回复制的文件数。
        """
        os.makedirs(dest_test_dir, exist_ok=True)
        copied = 0
        for root, dirs, files in os.walk(results_root):
            # 只处理路径中包含项目名的目录
            if project_name not in root:
                continue
            # 跳过 node_modules / build 临时目录
            if 'node_modules' in root or 'build' in root:
                continue
            for f in files:
                if not f.endswith('.js'):
                    continue
                src = os.path.join(root, f)
                # 读取内容判断是否引用 Migrations
                try:
                    with open(src, 'r', encoding='utf-8', errors='ignore') as fh:
                        content = fh.read()
                except Exception:
                    continue
                if 'Migrations' in content or 'Migrations.sol' in content:
                    # 跳过与 Migrations 相关的测试文件
                    continue
                dst = os.path.join(dest_test_dir, f)
                if os.path.exists(dst):
                    # 避免覆盖已存在同名文件
                    continue
                try:
                    shutil.copy2(src, dst)
                    copied += 1
                except Exception:
                    # 忽略单个文件复制错误
                    continue
        return copied

  

    # Parse project
    # info_path = Task.parse(project_dir)

    # Parse data
    # parse_data(info_path)

    # clear last dataset
    # clear_dataset()

    # Export data for multi-process
    # export_data()

    # project_name = os.path.basename(os.path.normpath(project_dir))

    # Modify SQL query to test the designated classes.
    sql_query = """
        SELECT id FROM method WHERE project_name='{}';
    """.format(project_name)

    # Start the whole process
    # start_generation(sql_query, multiprocess=False, repair=True, confirmed=False)
    # start_generation(sql_query, multiprocess=True, repair=True, confirmed=False)
    # 4. 生成测试用例（断点续跑：未完成才执行）
    if progress.get("generate") != "success":
        print("📌 开始生成测试用例...")
        start_generation(sql_query, multiprocess=False, repair=True, confirmed=True)
        save_progress(progress_file, "generate", "success")
        print("✅ 生成测试用例完成")
    else:
        print("⚠️ 生成测试用例步骤已完成，跳过！")

    # 生成完成后：将生成的 .js 测试复制到项目的 test/ 目录（跳过 Migrations，且不覆盖已存在文件）
    try:
        # workspace 根目录上一级（项目根）中的 results_Solidity
        base_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
        results_root = os.path.join(base_root, 'results_Solidity')
        project_name = os.path.basename(os.path.normpath(project_dir))
        dest_test_dir = os.path.join(project_dir, 'test')
        copied = 0
        if os.path.exists(results_root):
            copied = copy_generated_js_tests(results_root, project_name, dest_test_dir)
        print(f"📋 已将 {copied} 个生成的测试文件复制到 {dest_test_dir} (跳过 Migrations，避免覆盖)")
        save_progress(progress_file, "copy_tests", "success")
    except Exception as e:
        print(f"⚠️ 复制生成测试时发生错误：{e}")
        save_progress(progress_file, "copy_tests", "failed")

    # Export the result
    print("📌 开始分析结果...")
    result_analysis()
    print("✅ 结果分析完成")


if __name__ == '__main__':
    print("Make sure the config.ini is correctly configured.")
    seconds = 1
    while seconds > 0:
        print(seconds)
        time.sleep(1)  # Pause for 1 second
        seconds -= 1
    run()
