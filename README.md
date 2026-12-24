# EPL 2024–2025 Dataset Analytics

Hệ thống thu thập, chuẩn hoá và phân tích dữ liệu cầu thủ Ngoại Hạng Anh mùa giải 2024–2025 gồm 2 tầng đồng bộ:

1. **Web App Phân tích & Theo dõi Dataset (React + TypeScript + Express)** — chạy trực tiếp trên cổng `3000`:
   - **Tra cứu & So sánh**: Lọc, sắp xếp cầu thủ theo CLB/vị trí/số phút, xem hồ sơ 4 nhóm chỉ số, so sánh đối đầu tối đa 3 cầu thủ bằng biểu đồ Radar và xuất CSV.
   - **Thống kê Đội bóng**: Tính động trung bình (Mean), trung vị (Median), độ lệch chuẩn (Std) và xếp hạng đội dẫn đầu từng chỉ số.
   - **Định giá & Feature Importance**: Xem trọng số đặc trưng, mô phỏng định giá What-If theo thời gian thực và tự động huấn luyện hồi quy khi dataset có nhãn ETV.
   - **Phân cụm K-Means & PCA 2D/3D**: Chọn động số cụm `K` kèm biểu đồ Elbow/Silhouette, bản đồ PCA 2D và không gian PCA 3D xoay tương tác.
   - **Chất lượng & Quản lý Dataset**: Kiểm toán độ đầy đủ theo từng cột, theo dõi lịch sử cập nhật và nhập mở rộng dữ liệu từ CSV/JSON (Trộn thêm hoặc Thay thế).

2. **Pipeline Thu thập & Xử lý Python đã Refactor (`source_code/`)**:
   - Thống nhất schema cột qua `source_code/utils/data_cleaning.py` (Single Source of Truth).
   - Truy vấn SQLite tham số hoá an toàn trong `source_code/database/db_manager.py`.
   - Khắc phục lệch schema ở CLI lookup, thống kê, định giá (bổ sung `age` và `position`) và phân cụm (tự động giới hạn `K` theo cỡ mẫu).

## Chạy ứng dụng

Cần Python 3.10 trở lên và Node.js 22 trở lên. Chạy các lệnh trong thư mục gốc dự án.

```bash
python -m pip install -r source_code/requirements.txt
npm install
```

Mở terminal thứ nhất để chạy Flask trên cổng `5000`.

```bash
python source_code/api/app.py
```

Mở terminal thứ hai để chạy web tại [localhost:3000](http://localhost:3000).

```bash
npm run dev
```

Để kiểm tra bản build, chạy `npm run build` rồi `npm start` trong terminal web.
Nếu chạy Flask ở cổng khác, đặt biến môi trường `EPL_ANALYTICS_URL` cho Express
thành địa chỉ Flask tương ứng. Giá trị mặc định là `http://127.0.0.1:5000`.
Tra cứu cầu thủ, nhập và kiểm tra chất lượng dữ liệu vẫn có thể dùng khi Flask
dừng. Các trang phân tích sẽ báo lỗi kết nối và cho phép thử lại.

### Luồng phân tích

Express chuyển các yêu cầu dưới đây đến Flask. Mỗi yêu cầu phân tích nhận các
bản ghi đang mở trong trình duyệt, vì vậy dữ liệu CSV/JSON đã nhập dùng cùng các
hàm Python với pipeline SQLite. Phân tích qua API không cập nhật SQLite.

| Phương thức và đường dẫn | Nội dung JSON | Kết quả |
|---|---|---|
| `POST /api/analysis/teams` | `{ "players": [...] }` | Thống kê và xếp hạng CLB |
| `POST /api/analysis/clustering` | `{ "players": [...], "k": 3 }` | K-Means, Silhouette, tọa độ PCA và hồ sơ cụm. Có thể bỏ `k` để chọn tự động |
| `POST /api/analysis/valuation` | `{ "players": [...] }` | Chỉ số đánh giá, độ quan trọng của đặc trưng và định giá |
| `POST /api/analysis/simulation` | Vị trí, tuổi và các chỉ số của kịch bản What-If | Định giá theo công thức tham chiếu |

Danh mục `source_code/analysis/metric_catalog.json` cung cấp nhãn và chiều xếp hạng
dùng chung giữa Python và web. Ví dụ, số thẻ vàng thấp hơn được xếp cao hơn.
Thống kê đội sử dụng các chỉ số có dữ liệu ở ít nhất 20% bản ghi. Khi tệp nhập
thiếu các chỉ số xG và tịnh tiến để phân cụm, Python bổ sung các chỉ số bàn thắng,
kiến tạo và cú sút trên 90 phút nếu có đủ dữ liệu.

### Chạy pipeline và kiểm thử

```bash
python source_code/run.py --skip-scrape
npm test
npm run lint
cd source_code
python -m unittest discover -s tests -v
```

`--skip-scrape` dùng dữ liệu đã lưu trong SQLite. Pipeline trả mã thoát khác 0 khi
một bước lỗi hoặc không đủ dữ liệu để tạo kết quả. Các bước phân tích ghi tệp
tạm và chỉ đưa kết quả ra thư mục đích sau khi toàn bộ bước phân tích thành công.

## Dữ liệu mặc định mùa 2024–2025

SQLite và dataset mặc định của web chứa **502 bản ghi cầu thủ theo CLB của đủ 20 đội**.
Chỉ giữ các lượt thi đấu có tổng số phút **lớn hơn 90 tại CLB đó**. Cầu thủ đổi CLB trong mùa
có thể có hai bản ghi, mỗi bản ghi chứa thống kê cho một đội.

- Thống kê cơ bản lấy từ [bản lưu FBref của Siddhraj Thakor, phiên bản 2](https://www.kaggle.com/datasets/siddhrajthakor/fbref-premier-league-202425-player-stats-dataset), theo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Dự án lọc theo số phút, đổi tên cột và chuẩn hóa dữ liệu khi xuất SQLite và JSON. Phần dữ liệu FBref đã chuyển đổi giữ cùng giấy phép. Bản lưu có các chỉ số của bảng Standard. SQLite có thể giữ thêm chỉ số chi tiết đã lưu từ trước khi nhập.
- Có **29 nhãn ETV từ FootballTransfers**. Tệp `source_code/data/footballtransfers_etv_2024-25.csv` ghi số tiền bằng EUR, ngày công bố và URL của từng bài nguồn. Nhãn đến từ các bài khác ngày, thiên về những cầu thủ được đưa tin và chưa đủ để đánh giá chất lượng dự đoán cho toàn giải. Các bản ghi chưa xác minh được ETV giữ giá trị trống.
- Nếu trình duyệt còn lưu dataset cũ, có thể xuất bản đang dùng trước khi chọn **Khôi phục dữ liệu gốc** trên web.

Từ thư mục gốc, nhập lại dữ liệu và đồng bộ SQLite với cả hai tệp JSON bằng lệnh sau.

```bash
python source_code/import_season.py
```

Lệnh cập nhật theo cặp tên cầu thủ và CLB, giữ chỉ số đã lưu nếu dòng mới thiếu dữ liệu,
và không ghi đè ETV có ngày bằng giá trị lấy trực tiếp từ hồ sơ hiện tại. Dùng `--valuations`
để chỉ định một CSV FootballTransfers khác có cùng schema. Để phân tích mùa 2024–2025,
chạy `python source_code/run.py --skip-scrape`. Scraper trực tiếp của FootballTransfers
đọc giá trị hiện tại trên hồ sơ và khả năng truy cập phụ thuộc vào nguồn.

## Kết quả phân tích mùa 2024–2025

Tái tạo các bảng CSV và biểu đồ trong `source_code/output/` từ SQLite bằng lệnh sau.

```bash
python source_code/run.py --skip-scrape
```

### Định giá

Bộ dữ liệu có 29 nhãn ETV của FootballTransfers. Chia theo tên cầu thủ để các bản ghi
của cùng một người ở nhiều CLB luôn nằm cùng tập. Giữ riêng 6 bản ghi để kiểm tra.
Trên 23 bản ghi huấn luyện, thực hiện kiểm định chéo 5 fold và chọn mô hình có MAE
trung bình thấp nhất. Trong mỗi fold, trung vị để điền dữ liệu thiếu, mã hóa vị trí
và hệ số chuẩn hóa của Ridge được học từ phần huấn luyện của fold.

| Mô hình | MAE CV (triệu EUR) | MAE tập giữ lại (triệu EUR) | RMSE tập giữ lại (triệu EUR) | R² tập giữ lại |
|---|---:|---:|---:|---:|
| Ridge Regression | 32,15 | 47,15 | 48,27 | −8,67 |
| Gradient Boosting | 33,12 | 25,15 | 28,46 | −2,36 |
| Random Forest | 33,90 | 33,39 | 36,76 | −4,61 |

Ridge được chọn theo MAE trong kiểm định chéo. Cả ba mô hình có R² âm trên tập giữ
lại. Sáu mẫu kiểm tra và tỷ lệ nhãn thấp khiến kết quả rất nhạy với cách chia tập.
Mỗi nhãn ETV có ngày công bố riêng, còn các đặc trưng được tổng hợp theo cả mùa.
Vì vậy đây là phân tích hồi cứu và chưa chứng minh được khả năng dự báo trước ngày
công bố ETV hoặc tổng quát cho cả giải.
[Bảng MAE, RMSE và R² đầy đủ](source_code/output/model_comparison.csv) ·
[Biểu đồ tập giữ lại](source_code/output/model_comparison.png).

Trong Random Forest, ba đặc trưng đóng góp lớn nhất vào mức giảm sai số ở các nút
chia là xG không tính phạt đền mỗi 90 phút (22,8%), tổng số đường chuyền tịnh tiến
(14,9%) và tuổi (11,1%). Các tỷ trọng mô tả cách mô hình dùng đặc trưng trong tập
huấn luyện. Chúng không thể hiện chiều tác động lên ETV hay quan hệ nhân quả.
[Bảng đặc trưng](source_code/output/feature_importance.csv) ·
[Biểu đồ](source_code/output/feature_importance.png).

Web dùng chung quy trình đánh giá Python và các chỉ số trong bảng này khi dùng cùng
dataset. Để hiển thị dự đoán, API huấn luyện lại mô hình đã chọn trên toàn bộ nhãn
khả dụng sau khi đánh giá. What-If luôn dùng công thức tham chiếu. Khi có ETV của
ít hơn 10 cầu thủ khác nhau, trang định giá cũng dùng công thức đó cho dataset.

### K-Means và PCA

Phân cụm toàn bộ **502 bản ghi từ 20 CLB** bằng 5 chỉ số mỗi 90 phút gồm xG không
tính phạt đền, xAG, số lần dẫn bóng tịnh tiến, chuyền bóng tịnh tiến và nhận đường
chuyền tịnh tiến. Kiểm tra K từ 2 đến 15 và chọn **K = 2** với Silhouette **0,382**.

Cụm 0 có 327 bản ghi và vị trí phổ biến nhất là hậu vệ. Cụm 1 có 175 bản ghi,
vị trí phổ biến nhất là tiền đạo, với xG không tính phạt đền và số lần nhận
đường chuyền tịnh tiến mỗi 90 phút cao hơn. Các chỉ số đầu vào mô tả đóng góp có
bóng và tấn công nên nhóm của thủ môn cần được diễn giải trong phạm vi các chỉ số này.
Hai trục PCA đầu giải thích khoảng 76,0% phương sai, ba trục đầu khoảng 88,7%.

- [So sánh K](source_code/output/clustering_metrics.csv) · [Elbow và Silhouette](source_code/output/elbow_silhouette.png)
- [Hồ sơ các cụm](source_code/output/cluster_profiles.csv) · [Nhãn cụm và tọa độ PCA](source_code/output/player_clusters.csv)
- [PCA 2D](source_code/output/pca_2d_scatter.png) · [PCA 3D](source_code/output/pca_3d_scatter.png)

## Chuẩn bị bảo vệ

Mở [hướng dẫn bảo vệ](docs/bao-ve.md) để xem kịch bản demo, sơ đồ hệ thống, tham số
mô hình và cách tái tạo kết quả. [Tải bản sao SQLite và JSON cho demo offline](docs/demo/epl-2024-25-offline.zip).
