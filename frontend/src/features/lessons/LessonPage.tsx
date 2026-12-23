import { Link, useParams } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { useMe } from '../account/account'
import { LessonPlayer } from './LessonPlayer'
import { useLesson } from './lessons'
import { PageTitle } from '../../ui/PageTitle'

export function LessonPage() {
  const { slug = '' } = useParams()
  const { user, isPending: checkingUser } = useMe()
  const { data: lesson, error, refetch } = useLesson(slug, user?.id, !checkingUser)

  if (error) {
    return (
      <div className="mx-auto w-full max-w-3xl pt-4 lg:pt-8">
        <p role="alert" className="mb-4 text-bad">
          {error.message}
        </p>
        <div className="flex gap-2">
          <Button onClick={() => void refetch()}>Try again</Button>
          <Link to="/lessons" className={buttonClass('quiet')}>
            All lessons
          </Link>
        </div>
      </div>
    )
  }
  if (!lesson) return <p className="pt-6 text-muted">Loading the lesson…</p>
  return (
    <>
      <PageTitle>{lesson.title}</PageTitle>
      <LessonPlayer key={`${lesson.slug} ${user?.id}`} lesson={lesson} userId={user?.id} />
    </>
  )
}
