import React, { useState } from "react";
import {
  Alert,
  Button,
  Modal,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
  message,
} from "antd";
import {
  DownloadOutlined,
  SaveOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import * as XLSX from "xlsx";
import { apiFetch } from "@/lib/api";

export interface ExcelColumnMapping {
  header: string;
  key: string;
  sample?: string;
}

interface ImportResultRow {
  row: number;
  label: string;
  status: "success" | "skipped" | "error";
  message: string;
}

interface ExcelImportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  endpoint: string;
  /** Live backend template URL relative to /api (e.g. "/import/template/shifts") */
  templateUrl?: string;
  templateFileName: string;
  errorFileName: string;
  columns: ExcelColumnMapping[];
  sampleRows?: Array<Record<string, string | number>>;
  /** Static extra fields merged into every row (e.g. { role: "TEACHER" }) */
  fixedFields?: Record<string, any>;
  /** "flat" (default) or "class-sheets" where each sheet name is classTitle */
  parseMode?: "flat" | "class-sheets";
  onSuccess?: () => void;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  open,
  onClose,
  title,
  description,
  endpoint,
  templateUrl,
  templateFileName,
  errorFileName,
  columns,
  sampleRows = [],
  fixedFields,
  parseMode = "flat",
  onSuccess,
}) => {
  const [rows, setRows] = useState<any[]>([]);
  const [results, setResults] = useState<ImportResultRow[]>([]);
  const [summary, setSummary] = useState<{
    total: number;
    success: number;
    skipped: number;
    error: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const resetState = () => {
    setRows([]);
    setResults([]);
    setSummary(null);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleDownloadTemplate = async () => {
    if (templateUrl) {
      setDownloading(true);
      try {
        const base = import.meta.env.VITE_API_URL || "/api";
        const token = localStorage.getItem("lms_token");
        const resp = await fetch(`${base}${templateUrl}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!resp.ok) throw new Error("Không tải được file mẫu từ máy chủ.");
        const blob = await resp.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = templateFileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        return;
      } catch (err: any) {
        message.error(err?.message || "Lỗi khi tải file mẫu.");
      } finally {
        setDownloading(false);
      }
      return;
    }

    // Fallback static template
    const headerRow = columns.map((c) => c.header);
    const dataRows = sampleRows.map((sr) =>
      columns.map((c) => (sr[c.key] !== undefined ? sr[c.key] : ""))
    );
    const ws = XLSX.utils.aoa_to_sheet([headerRow, ...dataRows]);
    ws["!cols"] = columns.map((c) => ({
      wch: Math.max(c.header.length + 6, 18),
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, templateFileName);
  };

  const handleUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buf = e.target?.result;
        const wb = XLSX.read(buf, { type: "array", raw: false });

        if (parseMode === "class-sheets") {
          const parsed: any[] = [];
          let keyIdx = 0;

          const visibleSheets = wb.SheetNames.filter(
            (n) => n.trim().toLowerCase() !== "_danhmuc" && !n.startsWith("_")
          );

          for (const sheetName of visibleSheets) {
            const ws = wb.Sheets[sheetName];
            const matrix = XLSX.utils.sheet_to_json<any[]>(ws, {
              header: 1,
              defval: "",
            });
            if (!matrix.length) continue;

            // Detect multi-sheet format: A1 contains "khóa học"
            const a1 = String(matrix[0]?.[0] ?? "").trim().toLowerCase();
            if (a1.includes("khóa học") || a1.includes("khoa hoc")) {
              const meta = {
                classTitle: sheetName.trim(),
                courseTitle: String(matrix[0]?.[1] ?? "").trim(),
                teacherIdentifier: String(matrix[1]?.[1] ?? "").trim(),
                startDate: String(matrix[2]?.[1] ?? "").trim(),
                endDate: String(matrix[3]?.[1] ?? "").trim(),
                shiftCode: String(matrix[4]?.[1] ?? "").trim(),
                dayOfWeek: String(matrix[5]?.[1] ?? "").trim(),
                status: String(matrix[6]?.[1] ?? "").trim(),
              };

              // Find header row for student list (usually row 9 => index 8)
              let headerIdx = matrix.findIndex((r) =>
                r.some((c) => {
                  const s = String(c ?? "").trim().toLowerCase();
                  return s.includes("username") || s.includes("học viên") || s.includes("email");
                })
              );
              if (headerIdx < 0) headerIdx = 8;

              const stuCol =
                String(matrix[headerIdx]?.[1] ?? "").trim() ? 1 : 0;

              let studentCount = 0;
              for (let r = headerIdx + 1; r < matrix.length; r++) {
                const stuVal = String(matrix[r]?.[stuCol] ?? "").trim();
                if (!stuVal) continue;
                studentCount++;
                parsed.push({
                  _key: keyIdx++,
                  ...meta,
                  studentIdentifier: stuVal,
                });
              }
              if (studentCount === 0) {
                parsed.push({
                  _key: keyIdx++,
                  ...meta,
                  studentIdentifier: "",
                });
              }
            } else if (matrix.length >= 2) {
              // Fallback: flat table on this sheet
              const headers = (matrix[0] || []).map((h) =>
                String(h || "").trim().toLowerCase()
              );
              matrix
                .slice(1)
                .filter((r) => r.some((cell) => String(cell ?? "").trim() !== ""))
                .forEach((r) => {
                  const obj: Record<string, any> = { _key: keyIdx++ };
                  columns.forEach((col, cIdx) => {
                    const foundIdx = headers.indexOf(
                      col.header.trim().toLowerCase()
                    );
                    const kIdx = headers.indexOf(col.key.trim().toLowerCase());
                    const useIdx =
                      foundIdx >= 0 ? foundIdx : kIdx >= 0 ? kIdx : cIdx;
                    obj[col.key] = String(r[useIdx] ?? "").trim();
                  });
                  if (!obj.classTitle) obj.classTitle = sheetName.trim();
                  parsed.push(obj);
                });
            }
          }

          if (!parsed.length) {
            message.warning("Không đọc được lớp hoặc học viên nào từ file Excel.");
            return;
          }
          setRows(parsed);
          setResults([]);
          setSummary(null);
          message.success(
            `Đã đọc ${parsed.length} dòng từ ${visibleSheets.length} sheet lớp học.`
          );
          return;
        }

        // Standard single-sheet flat mode
        const firstSheet =
          wb.SheetNames.find(
            (n) => n.trim().toLowerCase() !== "_danhmuc" && !n.startsWith("_")
          ) || wb.SheetNames[0];
        const ws = wb.Sheets[firstSheet];
        const matrix = XLSX.utils.sheet_to_json<any[]>(ws, {
          header: 1,
          defval: "",
        });
        if (matrix.length < 2) {
          message.warning("File Excel không có dòng dữ liệu.");
          return;
        }
        const headers = (matrix[0] || []).map((h) =>
          String(h || "").trim().toLowerCase()
        );
        const parsed = matrix
          .slice(1)
          .filter((r) => r.some((cell) => String(cell ?? "").trim() !== ""))
          .map((r, idx) => {
            const obj: Record<string, any> = { _key: idx };
            columns.forEach((col, cIdx) => {
              const colHeader = col.header.trim().toLowerCase();
              const foundIdx = headers.findIndex(
                (h) => h === colHeader || h.startsWith(colHeader + " ")
              );
              const kIdx = headers.indexOf(col.key.trim().toLowerCase());
              const useIdx =
                foundIdx >= 0 ? foundIdx : kIdx >= 0 ? kIdx : cIdx;
              obj[col.key] = String(r[useIdx] ?? "").trim();
            });
            return obj;
          });
        setRows(parsed);
        setResults([]);
        setSummary(null);
        message.success(`Đã đọc ${parsed.length} dòng từ file.`);
      } catch {
        message.error("Không thể đọc file Excel. Vui lòng kiểm tra định dạng.");
      }
    };
    reader.readAsArrayBuffer(file);
    return false;
  };

  const handleImport = async () => {
    if (!rows.length) return;
    setLoading(true);
    try {
      const payloadRows = rows.map(({ _key, ...rest }) => ({
        ...rest,
        ...(fixedFields || {}),
      }));
      const res = await apiFetch<any>(endpoint, {
        method: "POST",
        body: JSON.stringify({ rows: payloadRows }),
      });
      const data = res?.data || res;
      setSummary(data?.summary || null);
      setResults(Array.isArray(data?.results) ? data.results : []);
      if (data?.summary?.success > 0) {
        message.success(
          `Import hoàn tất: ${data.summary.success} thành công, ${
            data.summary.skipped || 0
          } bỏ qua, ${data.summary.error || 0} lỗi.`
        );
        onSuccess?.();
      } else {
        message.warning(
          "Không có dòng nào import thành công. Vui lòng xem chi tiết lỗi."
        );
      }
    } catch (err: any) {
      message.error(err?.message || "Lỗi khi import dữ liệu.");
    } finally {
      setLoading(false);
    }
  };

  const errorResults = results.filter((r) => r.status === "error");

  const handleDownloadErrors = () => {
    if (!errorResults.length) return;
    const ws = XLSX.utils.aoa_to_sheet([
      ["Dòng / STT", "Đối tượng", "Trạng thái", "Lý do lỗi"],
      ...errorResults.map((r) => [r.row, r.label, "Lỗi", r.message]),
    ]);
    ws["!cols"] = [{ wch: 12 }, { wch: 28 }, { wch: 10 }, { wch: 52 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Danh sách lỗi");
    XLSX.writeFile(wb, errorFileName);
  };

  const previewColumns = columns.map((c) => ({
    title: c.header,
    dataIndex: c.key,
    key: c.key,
    ellipsis: true,
  }));

  const resultColumns = [
    { title: "Dòng", dataIndex: "row", key: "row", width: 70 },
    { title: "Đối tượng", dataIndex: "label", key: "label", width: 220 },
    {
      title: "Trạng thái",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (st: string) =>
        st === "success" ? (
          <Tag color="success">Thành công</Tag>
        ) : st === "skipped" ? (
          <Tag color="warning">Bỏ qua</Tag>
        ) : (
          <Tag color="error">Lỗi</Tag>
        ),
    },
    { title: "Chi tiết", dataIndex: "message", key: "message" },
  ];

  return (
    <Modal
      open={open}
      onCancel={handleClose}
      title={title}
      width={920}
      footer={
        <Space>
          <Button onClick={handleClose}>Đóng</Button>
          {errorResults.length > 0 && (
            <Button
              danger
              icon={<DownloadOutlined />}
              onClick={handleDownloadErrors}
            >
              Xuất {errorResults.length} dòng lỗi (.xlsx)
            </Button>
          )}
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={loading}
            disabled={rows.length === 0}
            onClick={handleImport}
          >
            Thực hiện Import ({rows.length} dòng)
          </Button>
        </Space>
      }
    >
      {description && (
        <Alert
          type="info"
          showIcon
          message={description}
          style={{ marginBottom: 14 }}
        />
      )}

      <Space style={{ marginBottom: 14 }} wrap>
        <Button
          icon={<DownloadOutlined />}
          loading={downloading}
          onClick={handleDownloadTemplate}
        >
          Tải file mẫu (.xlsx)
        </Button>
        <Upload
          accept=".xlsx,.xls,.csv"
          showUploadList={false}
          beforeUpload={handleUpload}
        >
          <Button type="primary" ghost icon={<UploadOutlined />}>
            Chọn file Excel
          </Button>
        </Upload>
        {rows.length > 0 && (
          <Typography.Text type="secondary">
            Đã nạp {rows.length} dòng dữ liệu.
          </Typography.Text>
        )}
      </Space>

      {summary && (
        <Alert
          style={{ marginBottom: 12 }}
          type={summary.error > 0 ? "warning" : "success"}
          showIcon
          message={`Tổng: ${summary.total} | Thành công: ${summary.success} | Bỏ qua: ${summary.skipped} | Lỗi: ${summary.error}`}
        />
      )}

      {results.length > 0 ? (
        <Table
          size="small"
          bordered
          rowKey={(r) => `${r.row}-${r.label}`}
          dataSource={results}
          columns={resultColumns}
          pagination={{ pageSize: 6 }}
          scroll={{ x: 700 }}
        />
      ) : (
        <Table
          size="small"
          bordered
          rowKey="_key"
          dataSource={rows}
          columns={previewColumns}
          pagination={{ pageSize: 5 }}
          scroll={{ x: 700 }}
          locale={{
            emptyText:
              "Bấm 'Tải file mẫu (.xlsx)' để nhận file có sẵn combobox dữ liệu mới nhất từ hệ thống, hoặc chọn file Excel để xem trước.",
          }}
        />
      )}
    </Modal>
  );
};

export default ExcelImportModal;
