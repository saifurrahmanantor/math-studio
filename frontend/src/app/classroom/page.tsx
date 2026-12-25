import type { Metadata } from 'next';
import { Classroom } from '@/components/shell/Classroom';
export const metadata: Metadata = { title: 'Classroom' };
export default function Page() { return <Classroom />; }
