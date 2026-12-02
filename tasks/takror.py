ombor=[{"nomi":"Sabzi", "qoldiq":2},
       {"nomi":"Pomidor", "qoldiq":33},
       {"nomi":"Bodring", "qoldiq":8}]

for tovar in ombor:
    if tovar["qoldiq"]<10:
        print(tovar["nomi"])
        
        
    
        
        
def choy_damla(choy, suv):        # def = "retsept yozaman". JS'da: function choy_damla(choy, suv) {
    return f"{suv} ml suvda {choy} choy"

natija = choy_damla("ko'k", 500)  # funksiyani chaqirish
print(natija)


def choy(shakar=1):          # shakar soni aytilmasa, 1 qoshiq soladi
    return f"{shakar} qoshiq shakarli choy"

print(choy())     # 1 qoshiq shakarli choy
print(choy(3))    # 3 qoshiq shakarli choy



def salomlash(ism):
    return f"Salom, {ism}!"
print(salomlash("Ali"))


def jami_narx(narx, soni):
    return narx*soni

print(jami_narx(4000, 3))




def chegirma(narx, foiz=10):
    return narx - narx * foiz / 100

print(chegirma(10000))
print(chegirma(10000, 20))


narxlar = [4000, 12000, 9000]
qimmatlar = [n for n in narxlar if n > 5000]
print(qimmatlar)


def kam_qolganlar(ombor, chegara=10):
    return [tovar["nomi"] for tovar in ombor if tovar["qoldiq"]<chegara]

print(kam_qolganlar(ombor))
print(kam_qolganlar(ombor,5))