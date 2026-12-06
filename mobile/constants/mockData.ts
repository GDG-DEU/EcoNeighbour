import { Bill, BillUploadResponse, LeaderboardEntry, NeighborhoodStats, User } from "@/types/api";

export const MOCK_USER: User = {
  id: "mock-user-1",
  email: "deneme@econeighbour.com",
  name: "Can Karaca",
  avatarUrl: "https://i.pravatar.cc/150?u=can",
  pushToken: null,
  neighborhoodId: "neighborhood-1",
  totalTreesSaved: 12.5,
  createdAt: new Date().toISOString(),
};

export const MOCK_BILLS: Bill[] = [
  {
    id: "bill-1",
    userId: "mock-user-1",
    type: "ELECTRICITY",
    rawImageUrl: "https://picsum.photos/400/600",
    address: "Atatürk Cad. No:5, Kadıköy, İstanbul",
    subscriberNumber: "12345678",
    periodStart: "2026-03-01",
    periodEnd: "2026-03-31",
    usage: 245.5,
    co2Kg: 57.2,
    treesSaved: 3.2,
    month: 3,
    year: 2026,
    isConfirmed: true,
  },
  {
    id: "bill-2",
    userId: "mock-user-1",
    type: "GAS",
    rawImageUrl: "https://picsum.photos/400/600",
    address: "Atatürk Cad. No:5, Kadıköy, İstanbul",
    subscriberNumber: "87654321",
    periodStart: "2026-03-01",
    periodEnd: "2026-03-31",
    usage: 110.0,
    co2Kg: 224.4,
    treesSaved: 1.5,
    month: 3,
    year: 2026,
    isConfirmed: true,
  },
];

export const MOCK_UPLOAD_RESPONSE: BillUploadResponse = {
  tempId: "temp-123",
  extractedData: {
    bill_type: "ELECTRICITY",
    address: "Bağdat Caddesi No:123 D:4, Suadiye, İstanbul",
    subscriber_number: "987654321",
    period_start: "2026-04-01",
    period_end: "2026-04-30",
    consumption_value: 312.4,
    usage_unit: "kWh",
    confidence: 0.92,
  },
};

export const MOCK_LEADERBOARD: LeaderboardEntry[] = [
  {
    rank: 1,
    neighborhoodRank: 1,
    user: { id: "u1", name: "Ahmet Yılmaz", avatarUrl: "https://i.pravatar.cc/150?u=u1" },
    totalCo2Kg: 120.5,
    treesSaved: 15.2,
  },
  {
    rank: 2,
    neighborhoodRank: 2,
    user: { id: "mock-user-1", name: "Can Karaca", avatarUrl: "https://i.pravatar.cc/150?u=can" },
    totalCo2Kg: 135.2,
    treesSaved: 12.5,
    isCurrentUser: true,
  },
  {
    rank: 3,
    neighborhoodRank: 1,
    user: { id: "u3", name: "Ayşe Demir", avatarUrl: "https://i.pravatar.cc/150?u=u3" },
    totalCo2Kg: 150.8,
    treesSaved: 10.1,
  },
  {
    rank: 4,
    neighborhoodRank: 3,
    user: { id: "u4", name: "Mehmet Öz", avatarUrl: "https://i.pravatar.cc/150?u=u4" },
    totalCo2Kg: 180.2,
    treesSaved: 8.4,
  },
];

export const MOCK_NEIGHBORHOOD_STATS: NeighborhoodStats = {
  neighborhoodId: "neighborhood-1",
  name: "Suadiye Mahallesi",
  month: 4,
  year: 2026,
  avgCo2Kg: 145.5,
  totalTreesSaved: 450.2,
  activeUsers: 124,
};
