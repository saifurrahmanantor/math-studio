import type { Metadata } from 'next';
import { Lessons } from '@/components/shell/Lessons';
export const metadata: Metadata = { title: 'Lessons' };
export default function Page() { return <Lessons />; }
