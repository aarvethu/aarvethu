import { ImageResponse } from 'next/og';
import { getPublicCollege } from '@/lib/public-catalog';

export const alt = 'AARVETHU college profile';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage({ params }: { params: { id: string } }) {
  const college = await getPublicCollege(params.id);
  const name = college?.name || 'Verified college profile';
  const location = college ? `${college.city}, ${college.state}` : 'India';

  return new ImageResponse(
    (
      <div style={{ background: '#062B52', color: 'white', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 64 }}>
        <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, letterSpacing: 3, color: '#FFB347' }}>AARVETHU</div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 64, fontWeight: 800, lineHeight: 1.1 }}>{name}</div>
          <div style={{ display: 'flex', marginTop: 24, fontSize: 32, color: '#DCE8F5' }}>{location}</div>
        </div>
        <div style={{ display: 'flex', fontSize: 26, color: '#DCE8F5' }}>Verified college information, courses, fees and admissions</div>
      </div>
    ),
    { ...size },
  );
}
