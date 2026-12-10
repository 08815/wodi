import random

from ui import ask_int, ask_yes_no, clear_screen, pause, print_banner, separator, show_descriptions
from words import WORD_PAIRS


def build_players(count):
    pair = random.choice(WORD_PAIRS)
    if random.random() < 0.5:
        civilian_word, undercover_word = pair
    else:
        undercover_word, civilian_word = pair
    undercover_id = random.randrange(count)
    players = []
    for player_id in range(count):
        is_undercover = player_id == undercover_id
        players.append({
            "id": player_id,
            "name": "玩家{}".format(player_id + 1),
            "alive": True,
            "role": "undercover" if is_undercover else "civilian",
            "word": undercover_word if is_undercover else civilian_word,
        })
    return players, civilian_word, undercover_word


def reveal_phase(players):
    clear_screen()
    separator()
    print("私密发词：请逐个传递设备，不要让其他人看到屏幕。")
    separator()
    pause("按回车开始发词...")
    for player in players:
        clear_screen()
        print("请把设备交给：{}".format(player["name"]))
        pause("确认周围无人后，按回车查看身份词...")
        print()
        print("{} 的身份词是：".format(player["name"]))
        print()
        print("        {}".format(player["word"]))
        print()
        pause("记住后按回车隐藏，并交给下一位...")
        clear_screen()
    print("所有人已查看完毕。")
    pause("按回车进入第一轮描述...")


def describe_phase(players, round_no):
    alive = [player for player in players if player["alive"]]
    descriptions = []
    for player in alive:
        while True:
            clear_screen()
            print("第 {} 轮 · 描述阶段".format(round_no))
            separator("-")
            print("当前发言：{}".format(player["name"]))
            print()
            print("本轮已有描述：")
            show_descriptions(descriptions)
            print()
            print("提示：只能描述，不能直接说出你拿到的词。")
            text = input("请输入你的描述：").strip()
            if not text:
                print("描述不能为空，再想想吧。")
                pause()
                continue
            if player["word"].lower() in text.lower():
                print("描述里不能直接包含你拿到的词，换个说法吧。")
                pause()
                continue
            descriptions.append((player["name"], text))
            break
    clear_screen()
    print("第 {} 轮 · 发言汇总".format(round_no))
    separator("-")
    show_descriptions(descriptions)
    print()
    pause("按回车进入投票...")
    return descriptions


def collect_votes(players, candidates, descriptions, round_no, is_revote):
    alive = [player for player in players if player["alive"]]
    votes = {}
    for position, voter in enumerate(alive, 1):
        options = [candidate for candidate in candidates if candidate["id"] != voter["id"]]
        if not options:
            continue
        while True:
            clear_screen()
            vote_name = "平票重投" if is_revote else "匿名投票"
            print("第 {} 轮 · {}（{}/{}）".format(round_no, vote_name, position, len(alive)))
            separator("-")
            print("本轮描述回顾：")
            show_descriptions(descriptions)
            print()
            print("{}，请选择你怀疑的人：".format(voter["name"]))
            for index, candidate in enumerate(options, 1):
                print("  {}. {}".format(index, candidate["name"]))
            raw = input("请输入编号：").strip()
            if not raw.isdigit():
                print("请输入列表里的数字编号。")
                pause()
                continue
            choice = int(raw)
            if 1 <= choice <= len(options):
                votes[voter["id"]] = options[choice - 1]["id"]
                break
            print("编号超出范围，请重新选择。")
            pause()
    return votes


def vote_phase(players, descriptions, round_no):
    candidates = [player for player in players if player["alive"]]
    for attempt in range(2):
        votes = collect_votes(players, candidates, descriptions, round_no, attempt == 1)
        counts = {player["id"]: 0 for player in candidates}
        for target_id in votes.values():
            counts[target_id] += 1
        clear_screen()
        print("第 {} 轮 · 票数统计".format(round_no))
        separator("-")
        for player in candidates:
            count = counts[player["id"]]
            print("  {:<7} {} {} 票".format(player["name"], "■" * count, count))
        max_count = max(counts.values())
        top = [player for player in candidates if counts[player["id"]] == max_count]
        print()
        if len(top) == 1:
            print("{} 得票最高，即将出局。".format(top[0]["name"]))
            pause("按回车公布出局结果...")
            return top[0]
        if attempt == 0:
            names = "、".join(player["name"] for player in top)
            print("出现平票：{}。请这些玩家重投一次。".format(names))
            candidates = top
            pause("按回车开始平票重投...")
            continue
        out = random.choice(top)
        print("再次平票，随机淘汰 {}。".format(out["name"]))
        pause("按回车公布出局结果...")
        return out


def check_winner(players, out):
    if out["role"] == "undercover":
        return "civilian"
    undercover = next(player for player in players if player["role"] == "undercover")
    alive_count = len([player for player in players if player["alive"]])
    if alive_count == 2 and undercover["alive"]:
        return "undercover"
    return None


def show_elimination(players, out, winner, civilian_word, undercover_word):
    undercover = next(player for player in players if player["role"] == "undercover")
    alive = [player for player in players if player["alive"]]
    clear_screen()
    print("出局公布")
    separator("-")
    print("  {} 被淘汰。".format(out["name"]))
    print("  身份：{}".format("卧底" if out["role"] == "undercover" else "平民"))
    print("  拿到的词是：{}".format(out["word"]))
    print("  存活玩家：{}".format("、".join(player["name"] for player in alive)))
    print()
    if not winner:
        return
    print("本局结束！")
    if winner == "civilian":
        print("卧底出局，平民胜利！")
    else:
        print("只剩两人且卧底仍存活，卧底胜利！")
    print("卧底是：{}".format(undercover["name"]))
    print("平民词：{}".format(civilian_word))
    print("卧底词：{}".format(undercover_word))
    print()
    pause("按回车结束本局...")


def play_game(count):
    players, civilian_word, undercover_word = build_players(count)
    reveal_phase(players)
    round_no = 1
    while True:
        descriptions = describe_phase(players, round_no)
        out = vote_phase(players, descriptions, round_no)
        out["alive"] = False
        winner = check_winner(players, out)
        show_elimination(players, out, winner, civilian_word, undercover_word)
        if winner:
            return
        round_no += 1
        pause("按回车进入第 {} 轮...".format(round_no))


def main():
    try:
        clear_screen()
        print_banner()
        print("欢迎来到《谁是卧底》。")
        print("规则：1 名卧底，其余平民；轮流描述自己的词，再投票找出卧底。")
        print()
        while True:
            count = ask_int("请输入玩家人数（3-8）：", 3, 8)
            play_game(count)
            if not ask_yes_no("是否继续下一局？(y/n)："):
                print()
                print("感谢游玩，期待下次再见。")
                break
    except (KeyboardInterrupt, EOFError):
        print()
        print()
        print("游戏已退出，期待下次再见。")


if __name__ == "__main__":
    main()
