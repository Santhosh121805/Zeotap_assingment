import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useNavigate } from '@tanstack/react-router';
import { submitRCA } from '@/api/incidents';
import type { RCAFormData, WorkItem } from '@/types';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';

const schema = z
  .object({
    incidentStart: z.string().min(1, 'Required'),
    incidentEnd: z.string().min(1, 'Required'),
    rootCauseCategory: z.enum([
      'HARDWARE',
      'NETWORK',
      'CODE_BUG',
      'CONFIG_ERROR',
      'THIRD_PARTY',
    ]),
    rootCauseDescription: z.string().min(20, 'Minimum 20 characters'),
    fixApplied: z.string().min(20, 'Minimum 20 characters'),
    preventionSteps: z.string().min(20, 'Minimum 20 characters'),
  })
  .refine((d) => new Date(d.incidentStart) < new Date(d.incidentEnd), {
    path: ['incidentEnd'],
    message: 'End must be after start',
  });

type FormValues = z.infer<typeof schema>;

const categoryOptions: { value: RCAFormData['rootCauseCategory']; label: string }[] = [
  { value: 'HARDWARE', label: 'Hardware Failure' },
  { value: 'NETWORK', label: 'Network Issue' },
  { value: 'CODE_BUG', label: 'Code Bug' },
  { value: 'CONFIG_ERROR', label: 'Configuration Error' },
  { value: 'THIRD_PARTY', label: 'Third Party' },
];

export function RCAForm({ workItem }: { workItem: WorkItem }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isValid, isSubmitted },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
  });

  const start = watch('incidentStart');
  const end = watch('incidentEnd');
  const desc = watch('rootCauseDescription') ?? '';
  const fix = watch('fixApplied') ?? '';
  const prev = watch('preventionSteps') ?? '';

  const mttr =
    start && end && new Date(end) > new Date(start)
      ? Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000)
      : null;

  const mutation = useMutation({
    mutationFn: (data: FormValues) => submitRCA(workItem.id, data),
    onSuccess: () => {
      toast.success('RCA submitted successfully');
      qc.invalidateQueries({ queryKey: ['incident', workItem.id] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
      navigate({ to: '/incidents/$id', params: { id: workItem.id } });
    },
    onError: (err: Error) => toast.error(err.message || 'Submission failed'),
  });

  const inputCls =
    'w-full rounded-md border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-gray-100 outline-none focus:border-blue-500';
  const labelCls = 'mb-1 block text-sm font-medium text-gray-200';
  const errCls = 'mt-1 text-xs text-red-400';

  return (
    <form
      onSubmit={handleSubmit((d) => mutation.mutate(d))}
      className="space-y-5"
      noValidate
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Incident Start Time</label>
          <input type="datetime-local" {...register('incidentStart')} className={inputCls} />
          {errors.incidentStart && <p className={errCls}>{errors.incidentStart.message}</p>}
        </div>
        <div>
          <label className={labelCls}>Incident End Time</label>
          <input type="datetime-local" {...register('incidentEnd')} className={inputCls} />
          {errors.incidentEnd && <p className={errCls}>{errors.incidentEnd.message}</p>}
          {mttr !== null && (
            <p className="mt-1 text-xs text-gray-400">MTTR: {mttr} minutes</p>
          )}
        </div>
      </div>

      <div>
        <label className={labelCls}>Root Cause Category</label>
        <select {...register('rootCauseCategory')} className={inputCls} defaultValue="">
          <option value="" disabled>
            Select category…
          </option>
          {categoryOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {errors.rootCauseCategory && (
          <p className={errCls}>{errors.rootCauseCategory.message}</p>
        )}
      </div>

      <div>
        <label className={labelCls}>Root Cause Description</label>
        <textarea
          rows={4}
          placeholder="Describe what caused the incident..."
          {...register('rootCauseDescription')}
          className={inputCls}
        />
        <div className="mt-1 flex justify-between">
          {errors.rootCauseDescription ? (
            <p className={errCls}>{errors.rootCauseDescription.message}</p>
          ) : (
            <span />
          )}
          <span className="text-xs text-gray-500">{desc.length} chars</span>
        </div>
      </div>

      <div>
        <label className={labelCls}>Fix Applied</label>
        <textarea
          rows={4}
          placeholder="Describe the fix that was applied..."
          {...register('fixApplied')}
          className={inputCls}
        />
        <div className="mt-1 flex justify-between">
          {errors.fixApplied ? (
            <p className={errCls}>{errors.fixApplied.message}</p>
          ) : (
            <span />
          )}
          <span className="text-xs text-gray-500">{fix.length} chars</span>
        </div>
      </div>

      <div>
        <label className={labelCls}>Prevention Steps</label>
        <textarea
          rows={4}
          placeholder="What steps will prevent this in future?"
          {...register('preventionSteps')}
          className={inputCls}
        />
        <div className="mt-1 flex justify-between">
          {errors.preventionSteps ? (
            <p className={errCls}>{errors.preventionSteps.message}</p>
          ) : (
            <span />
          )}
          <span className="text-xs text-gray-500">{prev.length} chars</span>
        </div>
      </div>

      {mutation.isError && (
        <p className="text-sm text-red-400">
          {(mutation.error as Error)?.message ?? 'Submission failed'}
        </p>
      )}

      <button
        type="submit"
        disabled={mutation.isPending || (isSubmitted && !isValid)}
        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {mutation.isPending && <LoadingSpinner className="h-4 w-4" />}
        Submit RCA &amp; Close Incident
      </button>
    </form>
  );
}
