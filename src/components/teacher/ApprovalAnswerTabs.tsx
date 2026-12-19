import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { ANSWER_FILTERS, ANSWER_FILTER_LABELS, matchesAnswerFilter, type AnswerClassification, type AnswerFilter } from '@/lib/approvalAnswerClassification';

export function ApprovalAnswerTabs({ label, values, openCopySuspects, value, onChange }: {
  label: string; values: AnswerClassification[];
  /** values와 같은 순서. 답변 전 복붙 의심 제출이면 true */
  openCopySuspects?: boolean[];
  value: AnswerFilter; onChange: (value: AnswerFilter) => void;
}) {
  return <div className="space-y-1">
    <div className="text-xs font-semibold text-muted-foreground">{label}</div>
    <Tabs value={value} onValueChange={v => onChange(v as AnswerFilter)}>
      <TabsList aria-label={`${label} 분류`} className="flex h-auto w-full flex-wrap justify-start gap-1">
        {ANSWER_FILTERS.map(filter => <TabsTrigger key={filter} value={filter} className="gap-1.5">
          {ANSWER_FILTER_LABELS[filter]} <Badge variant="secondary">{values.filter((v, index) => matchesAnswerFilter(v, filter, openCopySuspects?.[index] === true)).length}</Badge>
        </TabsTrigger>)}
      </TabsList>
    </Tabs>
  </div>;
}
