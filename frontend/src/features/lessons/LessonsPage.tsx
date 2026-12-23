import { Link } from 'react-router'
import { Button } from '../../ui/Button'
import { useMe } from '../account/account'
import { useCourses, type Course, type LessonSummary } from './lessons'
import { PageTitle } from '../../ui/PageTitle'

export function LessonsPage() {
  const { user, isPending: checkingUser } = useMe()
  const { data: courses, error, refetch } = useCourses(user?.id, !checkingUser)

  return (
    <div className="mx-auto w-full max-w-3xl pt-4 lg:pt-8">
      <PageTitle>Lessons</PageTitle>
      <h2 className="font-serif text-4xl">Lessons</h2>
      {error ? (
        <div role="alert" className="mt-4">
          <p className="text-bad">{error.message}</p>
          <Button className="mt-3" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : !courses ? (
        <p className="mt-4 text-muted">Loading lessons…</p>
      ) : (
        <>
          {!checkingUser && !user && (
            <p className="mt-3 text-muted">
              Anyone can take these.{' '}
              <Link
                to="/login"
                state={{ from: '/lessons' }}
                className="text-ivory underline decoration-line underline-offset-4"
              >
                Log in
              </Link>{' '}
              to keep your progress.
            </p>
          )}
          {courses.map((course) => (
            <CourseSection key={course.slug} course={course} />
          ))}
        </>
      )}
    </div>
  )
}

function CourseSection({ course }: { course: Course }) {
  const { lessons } = course
  const completed = lessons.filter((lesson) => lesson.completed).length
  return (
    <section aria-labelledby={course.slug} className="mt-8">
      <h3 id={course.slug} className="font-serif text-2xl">
        {course.title}
      </h3>
      <p className="mt-1 max-w-prose text-muted">{course.description}</p>
      <p className="mt-3 text-sm text-muted">
        {course.level}. {lessons.length} lessons{completed > 0 && `, ${completed} completed`}.
      </p>
      <ol className="mt-4 divide-y divide-line border-y border-line">
        {lessons.map((lesson, index) => (
          <li key={lesson.slug}>
            <Link
              to={`/lessons/${lesson.slug}`}
              className="flex items-baseline gap-4 py-4 transition-colors duration-150 hover:bg-surface sm:px-3"
            >
              <span aria-hidden className="w-5 shrink-0 text-right text-muted tabular-nums">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{lesson.title}</span>
                <span className="block text-muted">{lesson.summary}</span>
              </span>
              <Progress lesson={lesson} />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Progress({ lesson: { completed, stepsDone, stepCount } }: { lesson: LessonSummary }) {
  if (completed) return <span className="shrink-0 text-sm text-good">Completed</span>
  if (stepsDone === 0) return null
  return (
    <span className="shrink-0 text-sm text-muted tabular-nums">
      {stepsDone} of {stepCount}
    </span>
  )
}
