import tiktoken

enc=tiktoken.get_encoding("o200k_base")


gaplar = {
    "EN": "Hello, how many apples are left in the warehouse?",
    "RU": "Здравствуйте, сколько яблок осталось на складе?",
    "UZ": "Assalomu alaykum, omborda qancha olma qoldi?",
    "EN2": "Unbelievable",
    "RU2" : "Невораятно",
    "UZ2": "Ishonarsiz"
}



for til, gap in gaplar.items():
    tokenlar=enc.encode(gap)
    print(f"{til}:{len(tokenlar)} token")


print("---")
for t in enc.encode("o'qituvchilarimizdan"):
    print(enc.decode([t]))                        # har bir token'ni qaytadan matnga aylantiradi