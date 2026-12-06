import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { prisma } from "../index";
import axios from "axios";
import { BillType } from "@prisma/client";
import { randomBytes } from "crypto";
import { getRequestLogMeta, logError, sanitizeForLog } from "../utils/logger";

function toCo2(type: BillType, usage: number): number {
  return type === "ELECTRICITY" ? usage * 0.233 : usage * 2.04;
}

function co2ToTrees(co2Saved: number): number {
  return co2Saved / 1.75;
}

const pendingExtractions = new Map<
  string,
  { data: ExtractedBill; expiresAt: number }
>();

interface ExtractedBill {
  consumption_value: number | null;
  address_data: string | null;
  billing_period: string | null; // MM/YYYY format
  energy_kwh: number | null;
  emissions_kgco2e: number | null;
}

function generateTempId(): string {
  return randomBytes(16).toString("hex");
}

export async function uploadBill(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  if (!req.file) {
    res.status(400).json({ error: "Image file is required" });
    return;
  }

  try {
    // AI Service gerçek bir dosya yüklemesi (multipart/form-data) bekliyor
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(req.file.buffer)], {
      type: req.file.mimetype,
    });
    formData.append("file", blob, req.file.originalname);

    const aiResponse = await axios.post<ExtractedBill>(
      `${process.env.AI_SERVICE_URL}/api/v1/invoice/parse`,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
          // Not: AI Service şu an auth kontrolü yapmıyor ama gerekirse eklenebilir
        },
        timeout: 120000, // AI analizi uzun sürebilir
      },
    );

    const data = aiResponse.data;

    console.log("AI service response: ", data);

    // AI'dan gelen "MM/YYYY" formatını backend'in beklediği period_start/end formatına çevirelim
    let periodStart = "";
    let periodEnd = "";
    if (data.billing_period && data.billing_period.includes("/")) {
      const [month, year] = data.billing_period.split("/");
      periodStart = `${year}-${month}-01`;
      periodEnd = `${year}-${month}-28`; // Basit bir varsayım
    }

    // Backend'in beklediği yapıya map ediyoruz
    const mappedData = {
      bill_type: "ELECTRICITY",
      address: data?.address_data || "",
      subscriber_number: "N/A",
      period_start: periodStart,
      period_end: periodEnd,
      consumption_value: data?.consumption_value || 0,
      co2Kg: data?.emissions_kgco2e || 0, // AI'dan gelen salınım verisi
      usage_unit: "kWh",
      confidence: 1.0,
    };

    const tempId = generateTempId();
    pendingExtractions.set(tempId, {
      data: mappedData as any,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    res.json({ tempId, extractedData: mappedData });
  } catch (err: unknown) {
    logError("uploadBill AI service failure", err, {
      ...getRequestLogMeta(req),
      aiErrorPayload: sanitizeForLog(
        axios.isAxiosError(err) ? err.response?.data : undefined,
      ),
    });
    res.status(502).json({
      error:
        "AI servisi faturayı okuyamadı. Lütfen tekrar deneyin veya bilgileri el ile girin.",
    });
  }
}

export async function confirmBill(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const {
      type,
      address,
      subscriberNumber,
      usage,
      periodStart,
      periodEnd,
      usage_unit,
    } = req.body;

    // Validate type
    if (type !== "ELECTRICITY" && type !== "GAS") {
      res.status(400).json({ error: "type must be ELECTRICITY or GAS" });
      return;
    }

    // Validate usage
    const _usage = Number(usage);
    if (!Number.isFinite(usage) || usage <= 0) {
      res.status(400).json({ error: "usage must be a positive number" });
      return;
    }

    // Validate dates
    const _periodStart = new Date(periodStart);
    const _periodEnd = new Date(periodEnd);
    if (isNaN(_periodStart.getTime()) || isNaN(_periodEnd.getTime())) {
      res
        .status(400)
        .json({ error: "periodStart and periodEnd must be valid dates" });
      return;
    }
    if (_periodEnd <= _periodStart) {
      res.status(400).json({ error: "periodEnd must be after periodStart" });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const month = _periodEnd.getMonth() + 1;
    const year = _periodEnd.getFullYear();
    const billType: BillType = type as BillType;
    const co2Kg = toCo2(billType, _usage);

    // Calculate neighborhood average CO2 for same type/month/year
    let treesSaved: number | null = null;
    if (user.neighborhoodId) {
      const neighborhoodAvg = await prisma.bill.aggregate({
        where: {
          user: { neighborhoodId: user.neighborhoodId },
          type: billType,
          isConfirmed: true,
          month,
          year,
          userId: { not: user.id },
        },
        _avg: { co2Kg: true },
        _count: { id: true },
      });
      if (
        neighborhoodAvg._count.id > 0 &&
        neighborhoodAvg._avg.co2Kg !== null
      ) {
        const saved = co2ToTrees(neighborhoodAvg._avg.co2Kg - co2Kg);
        treesSaved = saved > 0 ? saved : null;
      }
    }

    // Previous month comparison
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    const prevBill = await prisma.bill.findUnique({
      where: {
        userId_type_month_year: {
          userId: user.id,
          type: billType,
          month: prevMonth,
          year: prevYear,
        },
      },
    });
    const prevMonthCo2 = prevBill?.co2Kg ?? null;
    const prevMonthTreesSaved =
      prevMonthCo2 !== null
        ? Math.max(0, co2ToTrees(prevMonthCo2 - co2Kg))
        : null;

    const existingBill = await prisma.bill.findUnique({
      where: {
        userId_type_month_year: {
          userId: user.id,
          type: billType,
          month,
          year,
        },
      },
    });

    // Save address to user profile on their first confirmed bill
    if (!user.address) {
      await prisma.user.update({
        where: { id: user.id },
        data: { address: address },
      });
    }

    const bill = await prisma.bill.upsert({
      where: {
        userId_type_month_year: {
          userId: user.id,
          type: billType,
          month,
          year,
        },
      },
      update: {
        address: address,
        subscriberNumber: subscriberNumber,
        periodStart: _periodStart,
        periodEnd: _periodEnd,
        usage,
        co2Kg,
        treesSaved,
        isConfirmed: true,
      },
      create: {
        userId: user.id,
        type: billType,
        address: address,
        subscriberNumber: subscriberNumber,
        periodStart: _periodStart,
        periodEnd: _periodEnd,
        usage,
        co2Kg,
        treesSaved,
        month,
        year,
        isConfirmed: true,
      },
    });

    const totalTreesSaved = await prisma.bill.aggregate({
      where: { userId: user.id, isConfirmed: true, treesSaved: { gt: 0 } },
      _sum: { treesSaved: true },
    });

    const statusCode = existingBill ? 200 : 201;
    res.status(statusCode).json({
      bill,
      feedback: {
        co2Kg,
        treesSavedVsNeighborhood: treesSaved,
        treesSavedVsPrevMonth: prevMonthTreesSaved,
        totalTreesSaved: totalTreesSaved._sum.treesSaved ?? 0,
      },
    });
  } catch (err) {
    console.log('hata', err)
    logError("confirmBill failed", err, getRequestLogMeta(req));
    res.status(500).json({ error: "Internal server error" });
  }
}
