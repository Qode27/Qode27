type Faq = { question: string; answer: string }

/**
 * Plain question-and-answer list. Every answer is visible (no accordion), which reads faster,
 * works without interaction, and gives search and answer engines the full text.
 */
export default function FaqList({ items }: { items: Faq[] }) {
  return (
    <dl className="grid gap-x-12 gap-y-10 border-t border-[var(--color-line)] pt-10 md:grid-cols-2">
      {items.map((item) => (
        <div key={item.question}>
          <dt className="text-lg font-semibold tracking-tight text-white">{item.question}</dt>
          <dd className="mt-3 max-w-[65ch] text-base text-[var(--color-muted)]">{item.answer}</dd>
        </div>
      ))}
    </dl>
  )
}
