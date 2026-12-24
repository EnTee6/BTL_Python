# Hướng dẫn bảo vệ đồ án

## Kịch bản trình bày 7 phút

| Thời lượng | Nội dung | Mở khi trình bày |
|---|---|---|
| 1 phút | Mục tiêu, nguồn dữ liệu, ngưỡng trên 90 phút tại từng CLB | Trang **Chất lượng & Dữ liệu** |
| 1 phút | Cách lưu dữ liệu và luồng phân tích chung của web và pipeline | [Sơ đồ kiến trúc](diagrams/architecture.svg) và [sơ đồ SQLite](diagrams/sqlite.svg) |
| 2 phút | Tra cứu một cầu thủ, so sánh hai cầu thủ, xem thống kê CLB | Trang **Tra cứu & So sánh** và **Thống kê Đội bóng** |
| 2 phút | Giải thích cách chia tập ETV, đọc bảng sai số, minh họa K-Means và PCA | Trang **Định giá & Trọng số** và **Phân cụm & PCA** |
| 1 phút | Trình bày giới hạn dữ liệu và kế hoạch cải thiện | Phần [Giới hạn và hướng phát triển](#giới-hạn-và-hướng-phát-triển) |

Mở đầu bằng phạm vi thực tế của bộ dữ liệu. Có **502 bản ghi theo cầu thủ và CLB**,
ứng với **495 tên cầu thủ** thuộc đủ **20 CLB** Ngoại hạng Anh 2024–2025.
Cầu thủ đổi CLB có thể xuất hiện ở hai dòng vì thống kê được tổng hợp theo thời gian
thi đấu cho từng đội. Có **29 nhãn ETV** của FootballTransfers, tương đương khoảng
**5,8%** số bản ghi. Các nhãn chưa xác minh được để trống.

## Kiến trúc và cơ sở dữ liệu

![Kiến trúc nhập dữ liệu và phân tích Python dùng chung cho pipeline và dashboard](diagrams/architecture.svg)

Pipeline phân tích dữ liệu từ SQLite và xuất CSV, PNG. Express chuyển yêu cầu phân
tích từ React đến Flask. Flask gọi cùng các hàm Python trên tập dữ liệu trình duyệt
đang mở. Vì vậy web có thể phân tích dữ liệu vừa nhập mà không thay đổi SQLite.

![Hai bảng SQLite liên kết theo tên cầu thủ và CLB](diagrams/sqlite.svg)

Mỗi bảng có khóa chính `id` riêng. Chỉ mục duy nhất trên `(player_name, club)` giúp
cập nhật dữ liệu khi nhập lại. Truy vấn dùng `LEFT JOIN` để giữ các cầu thủ chưa
có ETV. Quan hệ được thiết lập ở tầng truy vấn, còn chỉ mục duy nhất bảo đảm mỗi cặp khóa chỉ xuất hiện một lần trong mỗi bảng.

## Diễn giải thuật toán và tham số

### Thống kê CLB

Thống kê tính trên các chỉ số có dữ liệu ở ít nhất 20% bản ghi. Giá trị thiếu
được bỏ qua khi tính trung bình, trung vị và độ lệch chuẩn mẫu. Mỗi bảng hiển thị
số mẫu hợp lệ để người xem biết kết quả dựa trên bao nhiêu cầu thủ. Với các chỉ số
như số thẻ vàng, CLB có trung bình thấp hơn được xếp hạng cao hơn.

### Định giá

Biến mục tiêu là ETV do FootballTransfers công bố, quy đổi về EUR.
Chia theo **tên cầu thủ** để dữ liệu cùng người ở nhiều CLB nằm trong cùng một tập.
Tập giữ lại có 6 bản ghi. Trên 23 bản ghi huấn luyện, chia 5 fold và dùng MAE
trung bình để chọn mô hình. Trung vị điền thiếu, mã hóa vị trí và chuẩn hóa được
học trong phần huấn luyện của mỗi fold. Seed `42` dùng cho việc chia tập giữ lại
và các mô hình ngẫu nhiên.

| Mô hình | Cách giải thích khi bảo vệ | Tham số dùng trong bài |
|---|---|---|
| Ridge Regression | Hồi quy tuyến tính có phạt L2, giúp hạn chế hệ số quá lớn khi các chỉ số tương quan | `alpha=1.0`, chuẩn hóa các đặc trưng số |
| Random Forest | Lấy trung bình dự đoán của nhiều cây để giảm độ nhạy với một cây đơn | 120 cây, độ sâu tối đa 10, seed 42 |
| Gradient Boosting | Mỗi cây mới học để giảm sai số của mô hình hiện có | 100 cây, độ sâu tối đa 4, seed 42 |

**MAE** là sai số tuyệt đối trung bình tính bằng EUR. **RMSE** phạt sai số lớn mạnh
hơn MAE. **R²** so sánh sai số bình phương với mốc dự đoán bằng trung bình giá trị
trong tập đánh giá. R² âm nghĩa là mô hình có sai số bình phương lớn hơn mốc đó.

| Mô hình | MAE kiểm định chéo (triệu EUR) | MAE tập giữ lại (triệu EUR) | RMSE tập giữ lại (triệu EUR) | R² tập giữ lại |
|---|---:|---:|---:|---:|
| Ridge Regression | 32,15 | 47,15 | 48,27 | −8,67 |
| Gradient Boosting | 33,12 | 25,15 | 28,46 | −2,36 |
| Random Forest | 33,90 | 33,39 | 36,76 | −4,61 |

Ridge có MAE thấp nhất trong kiểm định chéo. Trên tập giữ lại này, Gradient Boosting
có MAE thấp hơn Ridge. Sáu mẫu kiểm tra khiến kết quả dễ thay đổi theo cách chia tập.
Cả ba R² đều âm, nên chỉ trình bày kết quả như một thử nghiệm hồi cứu trên mẫu nhỏ.

Độ quan trọng của Random Forest mô tả tỷ trọng giảm sai số ở các nút chia.
Ba đặc trưng đứng đầu là xG không tính phạt đền trên 90 phút (22,8%), tổng
đường chuyền tịnh tiến (14,9%) và tuổi (11,1%). Các tỷ trọng chỉ mô tả cách cây
sử dụng đặc trưng trong tập huấn luyện. Công thức What-If là phép ước lượng tham chiếu
cho thao tác minh họa trên dashboard.

### K-Means và PCA

- K-Means gán mỗi cầu thủ vào tâm cụm gần nhất rồi cập nhật tâm theo trung bình
  của cụm. Phân cụm dùng 5 chỉ số trên 90 phút gồm xG không tính phạt đền, xAG,
  dẫn bóng tịnh tiến, chuyền tịnh tiến và nhận đường chuyền tịnh tiến. Chuẩn hóa
  giúp các chỉ số có thang đo khác nhau cùng tham gia vào khoảng cách.
- Giữ đặc trưng có độ phủ ít nhất 30% và có độ biến thiên. Bổ sung trung vị khi
  thiếu giá trị. Thử K từ 2 đến 15, khởi tạo 10 lần cho mỗi K, tối đa 300 vòng
  lặp mỗi lần và dùng seed 42. Silhouette đo mức độ gần cụm của một điểm so với
  cụm lân cận. K có Silhouette cao nhất được chọn.
- PCA dùng phân rã giá trị kỳ dị để chiếu dữ liệu đã chuẩn hóa lên các trục giải
  thích nhiều phương sai nhất. PCA dùng để quan sát các cụm sau khi chạy K-Means.

Kết quả trên toàn bộ 502 bản ghi là **K = 2** và **Silhouette = 0,382**.
Cụm 0 có 327 bản ghi, với hậu vệ là vị trí phổ biến nhất. Cụm 1 có 175 bản ghi,
với tiền đạo là vị trí phổ biến nhất và xG không phạt đền cao hơn.
Hai trục PCA đầu giải thích khoảng **76,0%** phương sai, ba trục đầu khoảng **88,7%**.
Mức tách cụm còn hạn chế, đặc biệt khi diễn giải thủ môn bằng các chỉ số có bóng.

## Demo offline và phục hồi dữ liệu

Chuẩn bị trên máy trình bày trước khi ngắt mạng. Chạy các lệnh từ thư mục gốc dự án.

```powershell
python -m pip install -r source_code/requirements.txt
npm install
npm run build
```

[Bản sao offline mùa 2024–2025](demo/epl-2024-25-offline.zip) chứa ba tệp.

| Tệp | Dùng để làm gì |
|---|---|
| `premier_league.db` | Chạy pipeline và Flask trên bản sao SQLite |
| `players.json` | Nhập lại đủ 502 bản ghi trong trình duyệt |
| `manifest.json` | Kiểm tra số bản ghi, nguồn dữ liệu và SHA-256 của hai tệp |

### Terminal 1

Giải nén vào thư mục tạm, xác minh bản sao rồi chạy Flask trên bản sao. Có thể chạy
pipeline trước khi mở Flask để minh họa việc tái tạo báo cáo. Sau khi giải nén,
các lệnh bên dưới dùng dữ liệu cục bộ và bỏ qua bước cào.

```powershell
$DemoDir = Join-Path ([System.IO.Path]::GetTempPath()) ("epl-demo-" + [guid]::NewGuid().ToString("N"))
python -m zipfile -t docs/demo/epl-2024-25-offline.zip
python -m zipfile -e docs/demo/epl-2024-25-offline.zip $DemoDir
$Manifest = Get-Content -LiteralPath (Join-Path $DemoDir "manifest.json") -Raw | ConvertFrom-Json
foreach ($Entry in $Manifest.files.PSObject.Properties) {
    $Actual = (Get-FileHash -LiteralPath (Join-Path $DemoDir $Entry.Name) -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($Actual -ne $Entry.Value.sha256) { throw "Sai mã kiểm tra dữ liệu $($Entry.Name)" }
}
$env:EPL_DB_PATH = Join-Path $DemoDir "premier_league.db"
$env:EPL_OUTPUT_DIR = Join-Path $DemoDir "reports"
python source_code/run.py --skip-scrape
python source_code/api/app.py
```

### Terminal 2

```powershell
npm start
```

Mở [localhost:3000](http://localhost:3000) trong cửa sổ riêng tư để bắt đầu với
dataset mặc định. Nếu cần minh họa phục hồi, chọn **Nhập CSV / JSON**, chọn
**Thay thế toàn bộ**, rồi chọn `players.json` trong thư mục `$DemoDir`.
Trình duyệt có thể dùng phông hệ thống khi Google Fonts không tải được.

Nếu giao diện web không dùng được, mở hai sơ đồ SVG, các biểu đồ PNG và bảng CSV
trực tiếp từ repo. Có thể trình bày toàn bộ kết quả bằng những tệp này.

## Biểu đồ và bằng chứng tái tạo

Pipeline ở trên tạo lại các tệp trong `$DemoDir/reports`. Các liên kết sau trỏ tới
bản báo cáo đã lưu trong repo để mở ngay khi bảo vệ.

| Nội dung | Tệp đối chiếu |
|---|---|
| Thống kê đội | [Trung bình, trung vị và độ lệch chuẩn](../source_code/output/team_statistics.csv) · [CLB dẫn đầu](../source_code/output/best_teams_per_stat.csv) |
| Đánh giá mô hình | [Bảng MAE, RMSE, R²](../source_code/output/model_comparison.csv) · [Biểu đồ tập giữ lại](../source_code/output/model_comparison.png) |
| Đặc trưng định giá | [Bảng độ quan trọng](../source_code/output/feature_importance.csv) · [Biểu đồ Random Forest](../source_code/output/feature_importance.png) |
| Chọn K | [Bảng K và Silhouette](../source_code/output/clustering_metrics.csv) · [Biểu đồ Elbow và Silhouette](../source_code/output/elbow_silhouette.png) |
| Diễn giải cụm | [Hồ sơ cụm](../source_code/output/cluster_profiles.csv) · [Nhãn cụm và tọa độ PCA](../source_code/output/player_clusters.csv) · [PCA 2D](../source_code/output/pca_2d_scatter.png) · [PCA 3D](../source_code/output/pca_3d_scatter.png) |

Khi đối chiếu ở máy khác, so sánh số lượng bản ghi, K đã chọn và sai số trong
CSV. Kết quả có thể chênh lệch nhỏ ở số thập phân khi phiên bản thư viện số khác
nhau. Dấu của trục PCA có thể đảo mà vẫn biểu diễn cùng một không gian.

## Giới hạn và hướng phát triển

| Giới hạn hiện tại | Hướng phát triển |
|---|---|
| Chỉ 29/502 bản ghi có ETV, thiên về cầu thủ được đưa tin. Tập giữ lại có 6 mẫu và cả ba mô hình có R² âm | Mở rộng nhãn theo CLB, vị trí và nhóm giá trị. Dùng một mùa khác làm tập kiểm tra độc lập |
| ETV được công bố ở nhiều ngày, còn thống kê được tổng hợp cả mùa | Dùng dữ liệu cấp trận và chỉ lấy các trận trước ngày công bố ETV để đánh giá khả năng dự báo theo thời gian |
| Các cột chi tiết về phòng ngự và thủ môn còn thiếu ở nhiều CLB | Bổ sung nguồn cùng định nghĩa chỉ số và thử phân cụm riêng cho thủ môn |
| Tên cầu thủ và CLB là khóa ghép, nên biệt danh hoặc khác biệt chính tả có thể gây lệch khi nối hai nguồn | Lưu mã cầu thủ từ nguồn dữ liệu và đối chiếu danh tính trước khi ghép ETV |

### Câu hỏi thường gặp khi bảo vệ

- **Vì sao đủ 20 đội mà mô hình định giá vẫn yếu?** Phạm vi thống kê cầu thủ đã đủ
  20 đội, còn tập có nhãn ETV chỉ có 29 bản ghi và phân bố không cân bằng.
- **Vì sao chọn Ridge khi Gradient Boosting có MAE thấp hơn trong bảng kiểm tra?**
  Tiêu chí được ấn định trước là MAE trung bình của kiểm định chéo. Tập giữ lại
  được dùng để kiểm tra lựa chọn đó.
- **Vai trò của PCA trong phân cụm là gì?** K được chọn theo Silhouette sau K-Means.
  PCA được dùng để chiếu và trực quan hóa nhãn cụm đã tính.
- **Có thể dùng kết quả để định giá cầu thủ trước kỳ chuyển nhượng không?** Cần thêm
  dữ liệu theo thời điểm và một tập đánh giá ngoài mùa để kiểm chứng trường hợp đó.
