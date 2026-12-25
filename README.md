# Tet Calendar

Ứng dụng lịch Âm Dương và quản lý lịch trình, được xây dựng bằng Next.js App Router.

## Chạy ứng dụng

```bash
npm install
npm run dev
```

Mở `http://localhost:3000`.

## Kết nối Google Sheets qua Apps Script

Ứng dụng đọc và ghi danh sách lịch trình qua route máy chủ `/api/events`. URL triển khai Apps Script và token chỉ được lưu ở phía máy chủ Next.js, không đưa vào bundle trình duyệt.

1. Tạo một Google Spreadsheet để lưu sự kiện.
2. Mở **Extensions → Apps Script**, dán nội dung [google-apps-script/Code.gs](./google-apps-script/Code.gs) vào dự án và lưu.
3. Trong Apps Script, vào **Project Settings → Script Properties** và thêm:
   - `SPREADSHEET_ID`: phần ID trong URL Spreadsheet, nằm giữa `/d/` và `/edit`.
   - `API_TOKEN`: chuỗi bí mật ngẫu nhiên dài.
4. Chọn **Deploy → New deployment → Web app**. Chọn **Execute as: Me** và quyền truy cập phù hợp với cách bạn triển khai web (thường là **Anyone**). Sao chép URL kết thúc bằng `/exec`.
5. Tạo file `.env.local` ở thư mục dự án, cấu hình:

   ```env
   GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
   GOOGLE_APPS_SCRIPT_TOKEN=chuoi-bi-mat-trung-voi-API_TOKEN
   ```

6. Khởi động lại Next.js. Ứng dụng tải dữ liệu từ sheet khi mở; thêm, sửa hoặc xóa lịch trình sẽ cập nhật sheet `Events`.

Lần kết nối đầu tiên, nếu sheet chưa có sự kiện, ứng dụng nhập dữ liệu localStorage cũ (hoặc lịch mẫu nếu chưa có dữ liệu cũ) lên sheet. Nếu Apps Script chưa cấu hình hoặc tạm thời không truy cập được, ứng dụng tiếp tục hoạt động bằng localStorage và hiển thị thông báo khi đồng bộ thất bại.