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
