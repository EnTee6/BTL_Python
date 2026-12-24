# EPL 2024–2025 Dataset Analytics

Dashboard phân tích cầu thủ Ngoại hạng Anh mùa 2024–2025, hỗ trợ tra cứu, so sánh
cầu thủ, thống kê CLB, phân cụm và thử nghiệm định giá. Bộ dữ liệu đi kèm có
**502 bản ghi cầu thủ theo CLB của 20 đội**, trong đó **29 bản ghi có nhãn ETV**
từ FootballTransfers.

React và Express phục vụ dashboard. Flask và pipeline SQLite dùng chung các hàm
Python để thống kê, định giá, phân cụm K-Means và trực quan hóa PCA.

[Báo cáo cuối (PDF)](report/final_report.pdf) ·
[Hướng dẫn demo và bảo vệ](docs/bao-ve.md) ·
[Tải bộ dữ liệu demo offline gồm SQLite và JSON](docs/demo/epl-2024-25-offline.zip)

## Giao diện minh họa

**Tra cứu và so sánh cầu thủ**

[![Dashboard tra cứu 502 bản ghi và so sánh Mohamed Salah, Luis Díaz, Cody Gakpo của Liverpool](docs/screenshots/player-comparison.png)](docs/screenshots/player-comparison.png)

Ví dụ so sánh ba cầu thủ Liverpool trên bộ dữ liệu mặc định; có thể lọc theo CLB,
vị trí và số phút thi đấu. Nhãn chưa có được hiển thị N/a.

| Thống kê mô tả theo CLB | Phân cụm K-Means và PCA |
|---|---|
| [![Biểu đồ số bàn thắng trung bình theo CLB](docs/screenshots/team-statistics.png)](docs/screenshots/team-statistics.png) | [![Biểu đồ PCA 2D, Elbow và Silhouette trên 502 bản ghi](docs/screenshots/clustering-pca.png)](docs/screenshots/clustering-pca.png) |
| So sánh chỉ số trung bình của các đội; số bàn thắng được tính trên các bản ghi đủ điều kiện. | Hai cụm khi K = 2, kết hợp đường cong Inertia và điểm Silhouette để đánh giá cách chia cụm. |

## Chạy ứng dụng

Repo đã có sẵn dữ liệu mẫu. Sau khi cài các gói phụ thuộc, có thể chạy demo ngay
với dữ liệu đó. Môi trường đã kiểm thử: Windows x64, Python 3.14.3, Node.js
24.19.0 và npm 11.17.0. Chạy các lệnh sau từ thư mục gốc của repo.

### 1. Cài các gói phụ thuộc

```bash
python -m venv venv
# PowerShell: .\venv\Scripts\Activate.ps1 | bash: source venv/bin/activate
python -m pip install -r source_code/requirements.txt
npm ci
```

Các gói Python trực tiếp được ghim trong `requirements.txt`, các phụ thuộc bắc cầu
được ràng buộc trong `source_code/constraints.txt`. npm dùng `package-lock.json`.
Kích hoạt cùng môi trường Python trong terminal Flask và khi chạy pipeline/test.

### 2. Mở terminal Flask

```bash
python source_code/api/app.py
```

### 3. Mở terminal web

```bash
npm run dev
```

### 4. Kiểm tra ứng dụng

- Mở dashboard tại [localhost:3000](http://localhost:3000).
- Kiểm tra Express tại [localhost:3000/api/health](http://localhost:3000/api/health).
- Kiểm tra Flask và số lượng dữ liệu trong SQLite tại [localhost:5000/api/dataset/summary](http://localhost:5000/api/dataset/summary).

Để chạy bản build, dùng `npm run build` rồi `npm start` trong terminal web.
Nếu Flask chạy ở địa chỉ khác, đặt biến môi trường `EPL_ANALYTICS_URL` cho Express.
Giá trị mặc định là `http://127.0.0.1:5000`. Các trang phân tích cần Flask.
Khi Flask dừng, web vẫn cho phép tra cứu cầu thủ, nhập và kiểm tra dữ liệu.

## Chức năng

- **Tra cứu và so sánh** theo CLB, vị trí và số phút. Hồ sơ hiển thị tối đa
  5 nhóm chỉ số tùy dữ liệu sẵn có. Có thể so sánh tối đa 3 cầu thủ và xuất CSV.
- **Thống kê đội bóng** theo trung bình, trung vị và độ lệch chuẩn. Xếp hạng CLB
  theo các chỉ số có dữ liệu ở ít nhất 20% bản ghi.
- **Định giá** bằng mô hình hồi quy khi có ETV của ít nhất 10 cầu thủ khác nhau.
  Với ít nhãn hơn, dashboard hiển thị ước lượng bằng công thức tham chiếu.
  Mô phỏng What-If dùng công thức tham chiếu.
- **Phân cụm và PCA** với số cụm K có thể chọn, biểu đồ Elbow và Silhouette,
  cùng chế độ xem PCA 2D và 3D khi đủ đặc trưng.
- **Quản lý dữ liệu** qua kiểm tra độ đầy đủ, lịch sử nhập và tùy chọn trộn hoặc
  thay thế dữ liệu bằng CSV/JSON. Khi trộn, khóa là tên và CLB. Cột vắng mặt
  hoặc ô trống giữ giá trị cũ, còn `N/a` (CSV) hoặc `null` (JSON) ghi nhận
  giá trị thiếu. Tổng bàn thắng + kiến tạo được giữ theo tệp nếu có giá trị
  nhập rõ ràng. Nếu cột tổng vắng mặt hoặc để trống, hệ thống tính lại tổng
  khi bàn thắng hoặc kiến tạo thay đổi. Các chỉ số trên 90 phút có công thức
  được tính lại khi số liệu dùng trong công thức hoặc số phút tương ứng thay
  đổi. Chế độ thay thế chỉ dùng dữ liệu trong tệp mới và báo lỗi ở bước xem
  trước nếu có nhiều dòng cùng tên cầu thủ và CLB.

CSV dùng dấu phẩy để phân cách cột. Đặt ô chứa dấu phẩy, dấu nháy kép hoặc
xuống dòng trong cặp dấu nháy kép và viết dấu nháy kép bên trong ô thành
`""`. Bước xem trước chặn tệp có dấu nháy sai, tiêu đề thiếu tên cột hoặc
trùng tên cột, hay dòng có số cột khác tiêu đề. ETV nhập từ CSV hoặc JSON
phải tính bằng EUR. Có thể ghi `€40M`, `EUR 40M` hoặc số thuần `40000000`.
Số thuần được hiểu là EUR. Nếu có cột `etv_currency`, điền `EUR` hoặc để trống.

Để tra cứu qua CLI khi Flask đang chạy, dùng `python source_code/api/lookup.py --name Salah --club Liverpool`. Hai bộ lọc được kết hợp; có thể thêm `--export` để lưu các dòng khớp. Không tìm thấy kết quả không phải lỗi hệ thống; khi API không sử dụng được, CLI trả mã khác 0.

## Dữ liệu và pipeline

Bộ dữ liệu mặc định giữ bản ghi có **hơn 90 phút thi đấu tại từng CLB**. Cầu thủ
đổi đội trong mùa có thể xuất hiện ở nhiều dòng, mỗi dòng ứng với một CLB.

- Thống kê cơ bản lấy từ [bản lưu FBref của Siddhraj Thakor, phiên bản 2](https://www.kaggle.com/datasets/siddhrajthakor/fbref-premier-league-202425-player-stats-dataset).
  Phần dữ liệu FBref sau khi lọc và chuẩn hóa giữ giấy phép [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Tệp nhãn ETV](source_code/data/footballtransfers_etv_2024-25.csv) lưu giá trị
  bằng EUR, ngày công bố và đường dẫn bài nguồn. Bản ghi chưa xác minh được ETV
  để trống.

Bộ thu thập FootballTransfers tìm giá trị đơn gắn với nhãn `ETV` trên hồ sơ
cầu thủ, bỏ qua khoảng ETV và phí chuyển nhượng. Nhãn ETV ghi `N/a` được
giữ là giá trị thiếu ngay cả khi khối bên cạnh có giá. Nếu thiếu ETV hoặc có
các giá trị mâu thuẫn, kết quả là `N/a`. Truy cập trực tiếp có thể trả HTTP 403.
Để tái tạo kết quả phân tích, dùng dữ liệu đi kèm và chạy với `--skip-scrape`.

| Lệnh chạy từ thư mục gốc | Khi nào dùng |
|---|---|
| `python source_code/run.py --skip-scrape` | Phân tích SQLite hiện có và tái tạo CSV, PNG, cùng `normalized_players.json` trong `source_code/output/`. |
| `python source_code/import_season.py` | Nhập lại bản lưu của mùa giải, cập nhật SQLite theo cặp cầu thủ và CLB, rồi xuất JSON cho pipeline và dữ liệu mặc định của web. |

Dùng `--valuations` với lệnh nhập để chỉ định CSV FootballTransfers khác có cùng
cấu trúc. Khi trình duyệt còn lưu một bộ dữ liệu đã chỉnh sửa, có thể xuất bản đang
dùng trước khi chọn **Khôi phục bản gốc**. Pipeline trả mã thoát khác 0 khi một
bước phân tích lỗi hoặc thiếu dữ liệu để tạo kết quả.

## Kết quả chính

| Nội dung | Kết quả trên dữ liệu mặc định |
|---|---|
| Độ phủ | 502 bản ghi theo CLB, 20 đội, 29 nhãn ETV từ FootballTransfers. |
| Định giá | Ridge có MAE trung bình thấp nhất trong kiểm định chéo. Cả ba mô hình có R² âm trên tập giữ lại gồm 6 bản ghi. |
| Phân cụm | K-Means chọn K = 2 với Silhouette 0,382. Hai trục PCA đầu giải thích khoảng 76% phương sai. |

Nhãn ETV được công bố ở nhiều ngày, còn các chỉ số thi đấu được tổng hợp cả mùa.
Kết quả định giá mang tính hồi cứu trên mẫu nhỏ. Phương pháp, tham số và giới hạn
được trình bày trong [hướng dẫn bảo vệ](docs/bao-ve.md).

**Giao diện thử nghiệm hồi quy định giá**

[![Ba mô hình hồi quy ETV, sai số trên sáu bản ghi giữ lại, độ quan trọng đặc trưng và mô phỏng What-If](docs/screenshots/player-valuation.png)](docs/screenshots/player-valuation.png)

Thử nghiệm chỉ có 29/502 bản ghi mang nhãn ETV và sáu bản ghi giữ lại;
R² của cả ba mô hình đều âm. Giá trị What-If là kết quả mô phỏng theo công thức
tham chiếu, không phải phí chuyển nhượng hoặc dự báo đã được xác thực.

[Xem bảng đánh giá mô hình](source_code/output/model_comparison.csv) ·
[Xem độ quan trọng của đặc trưng](source_code/output/feature_importance.png) ·
[Xem biểu đồ PCA 2D](source_code/output/pca_2d_scatter.png) ·
[Xem bảng và biểu đồ khác](docs/bao-ve.md#biểu-đồ-và-bằng-chứng-tái-tạo)

## Kiến trúc và API

Express chuyển yêu cầu phân tích sang Flask với các bản ghi đang mở trong dashboard.
Các phép tính qua API xử lý dữ liệu gửi lên trong từng yêu cầu. Việc lưu lại SQLite
được thực hiện qua lệnh nhập riêng. Ba endpoint phân tích dữ liệu nhận JSON
dạng `{ "players": [...] }`. Với phân cụm, có thể gửi thêm trường `k`.

| Endpoint | Dữ liệu đầu vào |
|---|---|
| `POST /api/analysis/teams` | Mảng `players` gồm các bản ghi cầu thủ theo CLB. |
| `POST /api/analysis/clustering` | Mảng `players` và tùy chọn `k`. Mặc định dùng K có Silhouette cao nhất. |
| `POST /api/analysis/valuation` | Mảng `players` cùng nhãn ETV nếu có. |
| `POST /api/analysis/simulation` | Vị trí, tuổi và các chỉ số của kịch bản What-If. |

[Sơ đồ kiến trúc](docs/diagrams/architecture.svg) ·
[Sơ đồ SQLite](docs/diagrams/sqlite.svg)

## Kiểm thử

```bash
npm test
npm run lint
cd source_code
python -m unittest discover -s tests -v
```
