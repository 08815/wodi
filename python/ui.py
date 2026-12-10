import os


def clear_screen():
    os.system("cls" if os.name == "nt" else "clear")


def pause(prompt="按回车继续..."):
    input(prompt)


def separator(char="=", length=46):
    print(char * length)


def print_banner():
    separator()
    print("              谁 是 卧 底")
    print("            —— 文字版 · 午夜档案 ——")
    separator()
    print()


def ask_int(prompt, low, high):
    while True:
        raw = input(prompt).strip()
        if raw.isdigit():
            value = int(raw)
            if low <= value <= high:
                return value
        print("输入好像不太对，请输入 {} 到 {} 之间的整数。".format(low, high))


def ask_yes_no(prompt):
    while True:
        raw = input(prompt).strip().lower()
        if raw in ("y", "yes", "是", "好", "继续", "1"):
            return True
        if raw in ("n", "no", "否", "不", "退出", "0"):
            return False
        print("请回答 y 或 n（也可以输入“是”或“否”）。")


def show_descriptions(descriptions):
    if not descriptions:
        print("  还没有人发言。")
        return
    for index, (name, text) in enumerate(descriptions, 1):
        print("  {}. {}：{}".format(index, name, text))
