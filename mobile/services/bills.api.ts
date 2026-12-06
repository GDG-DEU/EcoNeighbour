import api from "./api";
import type { Bill, BillUploadResponse } from "@/types/api";

export async function uploadBill(
  formData: FormData,
): Promise<BillUploadResponse> {
  const { data } = await api.post<BillUploadResponse>(
    "/bills/upload",
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120000, // OCR işlemi uzun sürebilir
    },
  );
  return data;
}

export async function confirmBill(payload: {
  type: "ELECTRICITY" | "GAS";
  address: string;
  subscriberNumber: string;
  periodStart: string;
  periodEnd: string;
  usage: number;
  usage_unit: "kWh" | "m3";
  rawImageUrl?: string;
}): Promise<Bill> {
  const { data } = await api.post<Bill>("/bills/confirm", payload);
  return data;
}

export async function getMyBills(): Promise<Bill[]> {
  const { data } = await api.get<Bill[]>("/users/me/bills");
  return data;
}
