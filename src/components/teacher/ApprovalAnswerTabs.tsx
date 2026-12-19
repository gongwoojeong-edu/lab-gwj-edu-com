import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { ANSWER_FILTERS, ANSWER_FILTER_LABELS, overallAnswerGroup, type AnswerClassification, type AnswerFilter } from '@/lib/approvalAnswerClassification';

export function ApprovalAnswerTabs({ label, values, value, onChange }: {
  label: string; values: AnswerClassification[];
  value: AnswerFilter; onChange: (value: AnswerFilter) => void;
}) {
  const groups = values.map(overallAnswerGroup);
  return <div className="space-y-1">
    <div className="text-xs font-semibold text-muted-foreground">{label}</div>
    <Tabs value={value} onValueChange={v => onChange(v as AnswerFilter)}>
      <TabsList aria-label={`${label} 분류`} className="flex h-auto w-full flex-wrap justify-start gap-1">
        {ANSWER_FILTERS.map(filter => <TabsTrigger key={filter} value={filter} className="gap-1.5">
          {ANSWER_FILTER_LABELS[filter]} <Badge variant="secondary">{filter === 'all' ? groups.length : groups.filter(g => g === filter).length}</Badge>
        </TabsTrigger>)}
      </TabsList>
    </Tabs>
  </div>;
}
