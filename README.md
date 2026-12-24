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

## Chạy Web App

```bash
npm install
npm run dev
```

## Chạy Pipeline Python (tùy chọn khi cần cào thêm dữ liệu)

```bash
cd source_code
pip install -r requirements.txt
python run.py --skip-scrape
```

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
