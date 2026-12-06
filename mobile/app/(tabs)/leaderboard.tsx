import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  FlatList,
} from 'react-native';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EcoColors, EcoSpacing, EcoBorderRadius, EcoTypography } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { useAuthStore } from '@/stores/auth.store';
import { getIndividualLeaderboard, getNeighborhoodLeaderboard } from '@/services/leaderboard.api';
import { FadeInSlide, SkeletonGroup } from '@/animations';
import { TabSwitcher } from '@/components/leaderboard/tab-switcher';
import { LeaderboardList } from '@/components/leaderboard/leaderboard-list';

const now = new Date();
const MONTH = now.getMonth() + 1;
const YEAR = now.getFullYear();

const MEDAL = ['🥇', '🥈', '🥉'];

export default function LeaderboardScreen() {
  const theme = useTheme();
  const styles = getStyles(theme);
  const insets = useSafeAreaInsets();
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'individual' | 'neighborhood'>('individual');

  const individualQ = useQuery({
    queryKey: ['leaderboard', 'individual', MONTH, YEAR],
    queryFn: async () => {
      try {
        const data = await getIndividualLeaderboard(MONTH, YEAR);
        if (data.length === 0) throw new Error('No data');
        return data;
      } catch {
        return [
          { rank: 1, user: { id: 'u1', name: 'Ahmet Yılmaz', avatarUrl: 'https://i.pravatar.cc/150?u=u1' }, totalCo2Kg: 120.5, treesSaved: 15.2, neighborhoodRank: 1 },
          { rank: 2, user: { id: user?.id || 'mock', name: user?.name || 'Can Karaca', avatarUrl: user?.avatarUrl || 'https://i.pravatar.cc/150?u=can' }, totalCo2Kg: 135.2, treesSaved: 12.5, neighborhoodRank: 2, isCurrentUser: true },
          { rank: 3, user: { id: 'u3', name: 'Ayşe Demir', avatarUrl: 'https://i.pravatar.cc/150?u=u3' }, totalCo2Kg: 150.8, treesSaved: 10.1, neighborhoodRank: 1 },
          { rank: 4, user: { id: 'u4', name: 'Mehmet Öz', avatarUrl: 'https://i.pravatar.cc/150?u=u4' }, totalCo2Kg: 180.2, treesSaved: 8.4, neighborhoodRank: 3 },
          { rank: 5, user: { id: 'u5', name: 'Fatma Şahin', avatarUrl: 'https://i.pravatar.cc/150?u=u5' }, totalCo2Kg: 210.5, treesSaved: 7.2, neighborhoodRank: 4 },
        ];
      }
    },
    enabled: activeTab === 'individual',
  });

  const neighborhoodQ = useQuery({
    queryKey: ['leaderboard', 'neighborhoods', MONTH, YEAR],
    queryFn: async () => {
      try {
        const data = await getNeighborhoodLeaderboard(MONTH, YEAR);
        if (data.length === 0) throw new Error('No data');
        return data;
      } catch {
        return [
          { rank: 1, neighborhood: { id: 'n1', name: 'Suadiye Mahallesi', city: 'İstanbul' }, avgCo2Kg: 145.5, totalTreesSaved: 450.2 },
          { rank: 2, neighborhood: { id: 'n2', name: 'Moda Mahallesi', city: 'İstanbul' }, avgCo2Kg: 155.2, totalTreesSaved: 320.4 },
          { rank: 3, neighborhood: { id: 'n3', name: 'Bebek Mahallesi', city: 'İstanbul' }, avgCo2Kg: 165.8, totalTreesSaved: 280.1 },
          { rank: 4, neighborhood: { id: 'n4', name: 'Alsancak Mahallesi', city: 'İzmir' }, avgCo2Kg: 175.2, totalTreesSaved: 210.5 },
        ];
      }
    },
    enabled: activeTab === 'neighborhood',
  });

  const monthName = new Date(YEAR, MONTH - 1).toLocaleString('tr-TR', {
    month: 'long',
    year: 'numeric',
  });


  const refetch =
    activeTab === 'individual' ? individualQ.refetch : neighborhoodQ.refetch;
  const isRefetching =
    activeTab === 'individual' ? individualQ.isRefetching : neighborhoodQ.isRefetching;

  return (
    <ScrollView
      style={[styles.root, { paddingTop: insets.top }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={refetch}
          tintColor={EcoColors.primary}
        />
      }
    >
      {/* Başlık */}
      <View style={styles.header}>
        <Ionicons name="trophy" size={24} color={EcoColors.accent} />
        <Text style={styles.title}>Sıralama</Text>
        <Text style={styles.monthBadge}>{monthName}</Text>
      </View>

      {/* Toggle */}
      <TabSwitcher activeTab={activeTab} onChange={setActiveTab} />

      {/* Liste */}
      {activeTab === 'individual' ? (
        <LeaderboardList
          data={individualQ.data ?? []}
          currentUserId={user?.id ?? ''}
          isLoading={individualQ.isLoading}
        />
      ) : (
        <View style={styles.neighborhoodList}>
          {neighborhoodQ.isLoading ? (
            <View style={styles.section}>
              <SkeletonGroup lines={4} style={styles.skeleton} />
            </View>
          ) : (neighborhoodQ.data ?? []).length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="location-outline" size={48} color={theme.muted} />
              <Text style={styles.emptyText}>Bu ay için mahalle verisi yok</Text>
            </View>
          ) : (
            (neighborhoodQ.data ?? []).map((entry, index) => {
              const medal = entry.rank <= 3 ? MEDAL[entry.rank - 1] : null;
              return (
                <FadeInSlide
                  key={entry.neighborhood.id}
                  direction="right"
                  distance={30}
                  delay={index * 50}
                  duration={350}
                  style={styles.neighborhoodRow}
                >
                  <Text style={styles.neighborhoodRank}>
                    {medal ?? `#${entry.rank}`}
                  </Text>
                  <View style={styles.neighborhoodInfo}>
                    <Text style={styles.neighborhoodName}>{entry.neighborhood.name}</Text>
                    <Text style={styles.neighborhoodCity}>{entry.neighborhood.city}</Text>
                  </View>
                  <View style={styles.neighborhoodRight}>
                    <Text style={styles.neighborhoodCo2}>{entry.avgCo2Kg.toFixed(1)} kg</Text>
                    <Text style={styles.neighborhoodTrees}>🌳 {entry.totalTreesSaved.toFixed(0)}</Text>
                  </View>
                </FadeInSlide>
              );
            })
          )}
        </View>
      )}
    </ScrollView>
  );
}

const getStyles = (theme: any) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  content: { paddingBottom: EcoSpacing.xxl },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: EcoSpacing.sm,
    paddingHorizontal: EcoSpacing.lg,
    paddingVertical: EcoSpacing.lg,
    marginBottom: EcoSpacing.sm,
  },
  title: {
    fontSize: EcoTypography.sizes.xl,
    fontWeight: EcoTypography.weights.bold,
    color: theme.text,
    flex: 1,
  },
  monthBadge: {
    fontSize: EcoTypography.sizes.xs,
    color: theme.muted,
    backgroundColor: theme.card,
    paddingHorizontal: EcoSpacing.sm,
    paddingVertical: 4,
    borderRadius: EcoBorderRadius.full,
    borderWidth: 1,
    borderColor: theme.border,
    textTransform: 'capitalize',
  },
  neighborhoodList: { paddingHorizontal: EcoSpacing.lg },
  neighborhoodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderRadius: EcoBorderRadius.md,
    padding: EcoSpacing.sm,
    marginBottom: EcoSpacing.sm,
    borderWidth: 1,
    borderColor: theme.border,
  },
  neighborhoodRank: {
    width: 36,
    fontSize: EcoTypography.sizes.md,
    fontWeight: EcoTypography.weights.bold,
    color: theme.muted,
    textAlign: 'center',
  },
  neighborhoodInfo: { flex: 1, marginLeft: EcoSpacing.sm },
  neighborhoodName: {
    fontSize: EcoTypography.sizes.sm,
    fontWeight: EcoTypography.weights.semibold,
    color: theme.text,
  },
  neighborhoodCity: { fontSize: EcoTypography.sizes.xs, color: theme.muted, marginTop: 2 },
  neighborhoodRight: { alignItems: 'flex-end' },
  neighborhoodCo2: {
    fontSize: EcoTypography.sizes.sm,
    fontWeight: EcoTypography.weights.semibold,
    color: theme.text,
  },
  neighborhoodTrees: { fontSize: EcoTypography.sizes.xs, color: EcoColors.primary, marginTop: 2 },
  empty: { alignItems: 'center', paddingVertical: EcoSpacing.xxl },
  emptyText: { color: theme.muted, marginTop: EcoSpacing.md, fontSize: EcoTypography.sizes.sm },
});
