import type { ComponentProps } from 'react'
import { cn } from 'cn'

function Table({ className, scrollable = true, 'aria-labelledby': labelledBy, ...props }: ComponentProps<'table'> & { scrollable?: boolean }) {
  const table = <table data-slot="table" className={cn('w-full caption-bottom text-sm', className)} aria-labelledby={labelledBy} {...props} />
  if (!scrollable) return table

  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2"
      role="region" aria-labelledby={labelledBy} tabIndex={0}>
      {table}
    </div>
  )
}

function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" className={cn('[&_tr]:border-b', className)} {...props} />
}

function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody data-slot="table-body" className={cn('[&_tr:last-child]:border-0', className)} {...props} />
}

function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return <tr data-slot="table-row" className={cn('border-b transition-colors hover:bg-muted/50', className)} {...props} />
}

function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th data-slot="table-head" scope="col"
      className={cn('h-9 px-3 text-left align-middle font-medium whitespace-nowrap', className)} {...props} />
  )
}

function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return (
    <td data-slot="table-cell"
      className={cn('px-3 py-2 align-middle whitespace-nowrap', className)} {...props} />
  )
}

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell }
