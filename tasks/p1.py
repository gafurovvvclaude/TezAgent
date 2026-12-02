# 1-mashq: f-string

nomi = "Olma"
narx = 12000
print(f"{nomi} narxi: {narx} so'm")

# 2-mashq
tovarlar = ["Olma", "Non", "Sut", "Guruch", "Choy"]  # 5 ta tovar ro'yxati
print(tovarlar[0])     # birinchisi: hisob 0 dan boshlanadi
print(tovarlar[-1])    # oxirgisi: -1 "oxiridan birinchi" degani
print(len(tovarlar))   # nechta tovar borligi: 5



# 3-mashq
tovarlar.append("Shakar")   # ro'yxat oxiriga qo'shish. JS'da "push" edi
print(tovarlar)               # butun ro'yxatni chiqar

# 4-mashq
tovar = {"nomi": "Non", "narx": 4000, "qoldiq": 25}
print(tovar["narx"])        # narxni chiqar
tovar["qoldiq"] = 20          # qoldiqni 20 ga o'zgartir
print(tovar)    



# 5-mashq
for name in tovarlar:
    print(name)

# 6-mashq
for i, t in enumerate(tovarlar, start=1):
    print(f"{i}. {t}")


#7-mashq

# 7-mashq
yigindi = 0
for i in range(1, 11):
    yigindi = yigindi + i
    print(yigindi)
    
    
#8-mashq
qoldiq=3
if (qoldiq<5):
    print('Kam qoldi!')
elif (qoldiq<20):
    print("Ortancha.")
else:
    print("Yetarli")    
    
    
#9-mashq
nomlar=["Olma","Uzum","Tarvuz"]
narxlar=[12000, 20000, 32000]
for t, i in zip(nomlar, narxlar):
    print(t,"-",i)



# 10-mashq
ombor = [
    {"nomi": "Olma", "qoldiq": 3},
    {"nomi": "Non", "qoldiq": 25},
    {"nomi": "Sut", "qoldiq": 7},
]
for tovar in ombor:
    if (tovar["qoldiq"]) < 10:
        print(tovar["nomi"]) 
        
