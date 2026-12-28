# SpoolTrack — 5 dakikalık demo

Bu klasördeki dört Excel tamamen uydurmadır (proje, izometri, spool ve malzeme adları gerçek bir tersane veya yata ait değildir). Yeniden üretmek için: `python3 scripts/make_demo.py`.

Hazırlık: `npm run dev` ile açın (veya yayındaki adresi kullanın). Yerel modda çalışır, Firebase gerekmez. Telefonda göstermek için aynı Wi-Fi'deki telefondan bilgisayarın adresine girin. Demo öncesi tarayıcı verisini temizleyin ki “Henüz proje yok.” ekranından başlasın.

| Süre | Ekran | Ne gösterilir | Ne söylenir |
|---|---|---|---|
| 0:00–0:30 | Açılış | Boş uygulama, alt menü | “Tersanede izometri, spool ve malzemeyi tek telefondan takip ediyoruz. Excel'den yükleniyor, sahada tek dokunuşla güncelleniyor.” |
| 0:30–1:00 | Veri Yükleme → 1 | `DEMO YAT D-42` projesini oluşturun | “Proje adı tekrar edilemez.” |
| 1:00–1:40 | Veri Yükleme → İzometri | `1_demo_izometri.xlsx` seçin, önizleme: **14 yeni kayıt**, aktarın | “Hiçbir şey kaydedilmeden önce önizleme var. FO-201-001'in A ve B revizyonları ayrı tutuluyor.” |
| 1:40–2:20 | Veri Yükleme → Spool | `2_demo_spool.xlsx`: **36 yeni, 2 hata** | “Rev C diye bir izometri yok, ‘yarım’ diye bir durum yok; satır numarasıyla gösteriyor, sessizce yanlış kaydetmiyor.” Aktarın. |
| 2:20–2:50 | Veri Yükleme → Malzeme | `3_demo_toplam_malzeme.xlsx` (12) ve `4_demo_spool_malzeme.xlsx` (108) | “Toplam ihtiyaç, depo stoğu ve spool başına malzeme.” |
| 2:50–3:50 | Üretim | Zone Z01 → Fuel Oil. Üstte toplam/başlamadı/devam/bitti. FO-201-001-SP02 ve SP03'te **Bitti**'ye dokunun | “Saha mühendisi tek dokunuşla durum giriyor, ilerleme anında güncelleniyor.” ISO sekmesi: FO-201-001 rev A %100 Bitti, rev B henüz spool tanımlanmamış; Block B05'te FW-299-001 “Spool Tanımlanmamış”. |
| 3:50–4:30 | Malzeme | PIPE-DN50-CS satırı: kullanılan, kalan, eksik satın alma, kalan boru ağırlığı (kg) | “Biten spoolun malzemesi otomatik düşüyor; geri alırsanız geri geliyor. Eksik = kalan − stok.” Excel'e aktar. |
| 4:30–5:00 | Raporlar + Hesap | Tek Excel'de tüm raporlar; Hesap → “Üretim Mühendisi” görünümü | “Mühendis veri yükleme ve raporları görmez. Firebase'de bu yetkiler veritabanı kurallarıyla da korunuyor.” |

Demo verisinde başlangıçta 3 spool Bitti, 2 spool Devam Ediyor durumundadır, böylece ekranlar boş görünmez.
