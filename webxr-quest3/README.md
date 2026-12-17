# WebXR Quest 3 – Hand Tracking VR Locomotion (1:70 Scale)

Meta Quest 3 ve masaüstü tarayıcılarda çalışan, backend veya build işlemi gerektirmeyen WebXR tabanlı el takip navigasyon sistemi.

## 1:70 Ölçek ve Dönüşüm Yaklaşımı

- **Ölçek oranı:** `1 / 70` (≈ `0.014286`)
- **Referans insan boyu:** `1.70 m`
- **Referans göz yüksekliği:** `1.60 m`
- **Ölçeklenmiş göz yüksekliği:** `1.60 / 70 ≈ 0.02286` sahne birimi (`1 birim = 1 metre`)

**Önemli:** Meta Quest 3'ten gelen WebXR head tracking verileri gerçek dünya metreleriyle ölçülür. Kamerayı veya head pose verilerini doğrudan `1/70` ile çarpmak doğal baş takibini bozar. Bu projede:
1. Mimari sahne (`modelGroup`) `1:70` ölçeğinde oluşturulur.
2. Kullanıcı hareketi (`cameraRig`), yatay düzlemde (X, Z) ve dünya Y ekseni etrafında dönüşle (yaw) yönetilir.
3. Yürüyüş hızı gerçek `1.4 m/s` hızının `1:70` karşılığı olan `0.02 m/s` olarak uygulanır.
4. Quest 3'ün doğal baş pozisyonu ve rotasyonu hiç değiştirilmeden korunur.

## El Hareketi Kontrolleri

| El Hareketi | Fonksiyon |
|---|---|
| Başparmak + İşaret parmağı pinch | İleri yürüme |
| Başparmak + Serçe parmak pinch | Sağa rotasyon |
| Başparmak + Yüzük parmağı pinch | Sola rotasyon |
| Hiçbir pinch yok / el kaybı | Dur |

Masaüstü klavye kısayolları: `W/↑` ileri, `A/←` sola dön, `D/→` sağa dön.

## GitHub Pages Yayınlama

1. GitHub'da yeni bir **Public** repository oluşturun (örn: `quest3-hand-tracking`).
2. `index.html`, `css/`, `js/`, `assets/`, `tests/` ve `README.md` dosyalarını doğrudan repository kök dizinine yükleyin.
3. **Settings → Pages → Build and deployment** bölümünden **Deploy from a branch** seçin.
4. Branch: `main`, Folder: `/(root)` ayarlayıp **Save** butonuna basın.
5. Oluşan `https://<KULLANICI-ADI>.github.io/<REPO-ADI>/` HTTPS bağlantısını kullanın.

## Test Talimatları

### Masaüstü (Chrome / Edge)
1. Yayınlanan `github.io` bağlantısını açın.
2. **Start Camera** butonuna basın ve kamera izni verin.
3. El landmark noktalarının çizildiğini ve pinch hareketleriyle sahnede hareket/dönüş yapabildiğinizi doğrulayın.

### Meta Quest 3
1. Quest 3 ayarlarından **Hand Tracking** özelliğini açın ve kontrolcüleri kenara bırakın.
2. Quest Browser üzerinden aynı `github.io` bağlantısını açın.
3. **Enter VR** butonuna basarak `immersive-vr` oturumunu başlatın.
4. Elinizi headset görüş alanına getirerek pinch hareketlerini test edin.

## Otomatik Testler
```bash
node --test tests/gestures.test.mjs
```

## Doğrulama Notu
Bu kod tabanı henüz fiziksel bir Meta Quest 3 cihazında çalıştırılarak test edilmemiştir; native WebXR el takibi ve `1:70` ölçek deneyiminin gerçek donanım üzerinde doğrulanması gerekmektedir.
