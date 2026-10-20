/** College search: client/web/src/features/student/{search,search-filters}.tsx. */
import React, {useState} from 'react';
import {FlatList, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useQueryClient} from '@tanstack/react-query';
import {CollegePhotoCard} from '@mobile/components/ui/CollegePhotoCard';
import {LuminaEmpty, LuminaLoading} from '@mobile/components/ui/Lumina';
import {L, T} from '@mobile/components/ui/tokens';
import {request} from '@mobile/lib/request';
import {FilterSheet} from './FilterSheet';
import {type SearchFilters, useColleges, useStudentProfile, useToggleCompare, useToggleSave} from './hooks';

export function SearchScreen({route, navigation}: any) {
  const initial = route.params || {};
  // Seed from the full deep-link filter set (linking.ts) — parity with web
  // search.tsx, which reads query/state/category/institutionType/degree/branch
  // from the URL and keeps the rest in sidebar state. A shared link keeps every
  // filter; unknown/absent params degrade to an unfiltered default, never crash.
  const [filters, setFilters] = useState<SearchFilters>({query: initial.query || '', limit: 100, state: initial.state || undefined, ownership: initial.ownership || undefined, category: initial.category || undefined, institutionType: initial.institutionType || undefined, degree: initial.degree || undefined, branch: initial.branch || undefined, courseLevel: initial.courseLevel || undefined, sort: initial.sort || undefined, minFee: Number.isFinite(Number(initial.minFee)) && Number(initial.minFee) > 0 ? Number(initial.minFee) : undefined, maxFee: Number.isFinite(Number(initial.maxFee)) && Number(initial.maxFee) > 0 ? Number(initial.maxFee) : undefined, hostel: initial.hostel === '1' || initial.hostel === 'true' ? true : undefined, openOnly: initial.openOnly === '1' || initial.openOnly === 'true' ? true : undefined, availOnly: initial.availOnly === '1' || initial.availOnly === 'true' ? true : undefined});
  const [filterOpen, setFilterOpen] = useState(false);
  const {data, isLoading, error} = useColleges(filters);
  const {data: profile} = useStudentProfile();
  const queryClient = useQueryClient();
  const save = useToggleSave();
  const compare = useToggleCompare();
  function openCollege(id: string) {
    void queryClient.prefetchQuery({queryKey: ['college', id], queryFn: () => request(`/colleges/${id}`), staleTime: 5 * 60_000});
    navigation.navigate('CollegeProfile', {id});
  }
  const active = Object.entries(filters).filter(([key, value]) => key !== 'query' && key !== 'limit' && value !== undefined && value !== '' && value !== false);
  return <SafeAreaView edges={[]} style={styles.screen}><View style={styles.header}><Text style={styles.heading}>Explore colleges</Text><TextInput style={styles.search} placeholder="Search colleges or cities" value={filters.query || ''} onChangeText={query => setFilters(previous => ({...previous, query}))}/><View style={styles.toolbar}><Pressable style={styles.filter} onPress={() => setFilterOpen(true)}><Text style={styles.filterText}>Filters {active.length ? `(${active.length})` : ''}</Text></Pressable><Text style={styles.count}>{data?.count || 0} results</Text></View>{active.length ? <View style={styles.chips}>{active.map(([key, value]) => <Pressable key={key} onPress={() => setFilters(previous => ({...previous, [key]: undefined}))} style={styles.chip}><Text style={styles.chipText}>{key}: {String(value)} ×</Text></Pressable>)}</View> : null}</View>
    {isLoading ? <LuminaLoading/> : error ? <LuminaEmpty title="Search unavailable" body={error instanceof Error ? error.message : 'Try again.'}/> : <FlatList data={data?.colleges || []} keyExtractor={college => college.id} contentContainerStyle={styles.list} renderItem={({item}) => <CollegePhotoCard college={item} onOpen={() => openCollege(item.id)} onSave={() => save.mutate(item.id)} onCompare={() => compare.mutate(item.id)} saved={profile?.saved_colleges?.includes(item.id)} compared={profile?.compare_list?.includes(item.id)}/>} ListEmptyComponent={<LuminaEmpty title="No colleges match" body="Try fewer filters or a different search."/>}/>}
    <FilterSheet visible={filterOpen} filters={filters} onChange={setFilters} onClose={() => setFilterOpen(false)}/>
  </SafeAreaView>;
}
const styles = StyleSheet.create({screen: {flex: 1, backgroundColor: L.background}, header: {paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 10}, heading: {fontSize: 24, fontWeight: '600', color: L.foreground}, search: {height: 48, borderRadius: 24, paddingHorizontal: 18, borderWidth: 1, borderColor: L.border, backgroundColor: L.card, color: L.foreground}, toolbar: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}, filter: {minHeight: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1, borderColor: T.trust, justifyContent: 'center'}, filterText: {color: T.trust, fontWeight: '700'}, count: {color: L.mutedForeground, fontSize: 13}, chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 7}, chip: {borderRadius: 20, backgroundColor: L.muted, paddingHorizontal: 10, paddingVertical: 6}, chipText: {color: L.mutedForeground, fontSize: 11}, list: {paddingHorizontal: 16, paddingBottom: 30, gap: 14}});
