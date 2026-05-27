import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertContent,
  AlertDescription,
  AlertIndicator,
  AlertRoot,
  AlertTitle,
  Badge,
  Box,
  Button,
  Flex,
  Grid,
  Heading,
  HStack,
  Input,
  NativeSelectField,
  NativeSelectIndicator,
  NativeSelectRoot,
  Skeleton,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react';
import PagePlaceholder from '../components/PagePlaceholder';
import useAuth from '../hooks/useAuth';
import apiClient from '../lib/apiClient';

const NOTE_STORAGE_KEY = 'scms.studentNotes.v1';

const EMPTY_NOTE_FORM = {
  courseId: '',
  title: '',
  body: '',
};

async function fetchMyCourses() {
  const response = await apiClient.get('/enrollments/my-courses');
  return response?.data?.data || [];
}

async function fetchFacultyCourses() {
  const response = await apiClient.get('/courses', {
    params: {
      facultyId: 'me',
    },
  });

  return response?.data?.data || [];
}

function getCourseOption(item, role) {
  if (role === 'faculty') {
    return {
      id: item.id,
      name: item.courseName,
      meta: `${item.departmentName || 'Department TBA'} | ${item.credits || 0} credits`,
    };
  }

  return {
    id: item.course?.id,
    name: item.course?.courseName,
    meta: `${item.course?.facultyName || 'Faculty TBA'} | ${item.course?.credits || 0} credits`,
  };
}

function readStoredNotes(studentId) {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(NOTE_STORAGE_KEY) || '{}');
    return Array.isArray(parsed?.[studentId]) ? parsed[studentId] : [];
  } catch {
    return [];
  }
}

function writeStoredNotes(studentId, notes) {
  const parsed = JSON.parse(window.localStorage.getItem(NOTE_STORAGE_KEY) || '{}');
  parsed[studentId] = notes;
  window.localStorage.setItem(NOTE_STORAGE_KEY, JSON.stringify(parsed));
}

function getErrorMessage(error, fallbackMessage) {
  return error?.response?.data?.message || error?.message || fallbackMessage;
}

function formatDateTime(value) {
  if (!value) {
    return '--';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function NotesPage() {
  const { user } = useAuth();
  const storageOwnerKey = `${user?.role || 'guest'}:${user?.id || 'guest'}`;
  const [noteForm, setNoteForm] = useState(EMPTY_NOTE_FORM);
  const [notes, setNotes] = useState(() => readStoredNotes(storageOwnerKey));
  const [selectedCourseId, setSelectedCourseId] = useState('all');

  const coursesQuery = useQuery({
    queryKey: ['course-notes', 'courses', user?.role],
    queryFn: user?.role === 'faculty' ? fetchFacultyCourses : fetchMyCourses,
    enabled: user?.role === 'student' || user?.role === 'faculty',
  });

  const courseOptions = useMemo(
    () => (coursesQuery.data || []).map((item) => getCourseOption(item, user?.role)).filter((item) => item.id),
    [coursesQuery.data, user?.role]
  );
  const courseNameById = useMemo(() => {
    const map = new Map();

    courseOptions.forEach((course) => {
      map.set(String(course.id), course.name);
    });

    return map;
  }, [courseOptions]);

  const visibleNotes = useMemo(
    () =>
      notes.filter((note) => selectedCourseId === 'all' || String(note.courseId) === selectedCourseId),
    [notes, selectedCourseId]
  );

  if (user?.role !== 'student' && user?.role !== 'faculty') {
    return (
      <PagePlaceholder
        title="Notes"
        description="Course notes are available for student and faculty accounts."
      />
    );
  }

  const handleFieldChange = (field, value) => {
    setNoteForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const title = noteForm.title.trim();
    const body = noteForm.body.trim();

    if (!noteForm.courseId || !title || !body) {
      return;
    }

    const nextNotes = [
      {
        id: crypto.randomUUID(),
        courseId: noteForm.courseId,
        title,
        body,
        createdAt: new Date().toISOString(),
      },
      ...notes,
    ];

    setNotes(nextNotes);
    writeStoredNotes(storageOwnerKey, nextNotes);
    setNoteForm(EMPTY_NOTE_FORM);
  };

  const handleDelete = (noteId) => {
    const nextNotes = notes.filter((note) => note.id !== noteId);
    setNotes(nextNotes);
    writeStoredNotes(storageOwnerKey, nextNotes);
  };

  return (
    <VStack align="stretch" gap={6}>
      <Flex align={{ base: 'start', md: 'center' }} justify="space-between" direction={{ base: 'column', md: 'row' }} gap={3}>
        <Box>
          <Heading size="lg" color="scms.ink">
            Course Notes
          </Heading>
          <Text mt={1} color="blackAlpha.700">
            Personal notes organized by {user?.role === 'faculty' ? 'assigned courses' : 'enrolled courses'}.
          </Text>
        </Box>

        <Badge bg="blackAlpha.900" color="white" borderRadius="full" px={3} py={1.5}>
          {notes.length} saved
        </Badge>
      </Flex>

      {coursesQuery.isPending ? (
        <Box bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={5}>
          <VStack align="stretch" gap={3}>
            <Skeleton height="18px" borderRadius="md" />
            <Skeleton height="18px" borderRadius="md" />
            <Skeleton height="120px" borderRadius="xl" />
          </VStack>
        </Box>
      ) : null}

      {coursesQuery.isError ? (
        <AlertRoot status="error" borderRadius="xl" borderWidth="1px">
          <AlertIndicator />
          <AlertContent>
            <AlertTitle>Unable to load courses</AlertTitle>
            <AlertDescription>{getErrorMessage(coursesQuery.error, 'Please refresh and try again.')}</AlertDescription>
          </AlertContent>
        </AlertRoot>
      ) : null}

      {!coursesQuery.isPending && !coursesQuery.isError ? (
        <Grid templateColumns={{ base: '1fr', xl: '420px minmax(0, 1fr)' }} gap={4}>
          <Box bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={5}>
            <Heading size="md" color="scms.ink" mb={4}>
              Add Note
            </Heading>

            <VStack as="form" align="stretch" gap={4} onSubmit={handleSubmit}>
              <Box>
                <Text mb={1.5} fontSize="sm" fontWeight="medium" color="scms.ink">
                  Course
                </Text>
                <NativeSelectRoot>
                  <NativeSelectField
                    value={noteForm.courseId}
                    onChange={(event) => handleFieldChange('courseId', event.target.value)}
                    required
                  >
                    <option value="">Select course</option>
                    {courseOptions.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.name}
                      </option>
                    ))}
                  </NativeSelectField>
                  <NativeSelectIndicator />
                </NativeSelectRoot>
              </Box>

              <Box>
                <Text mb={1.5} fontSize="sm" fontWeight="medium" color="scms.ink">
                  Title
                </Text>
                <Input
                  value={noteForm.title}
                  onChange={(event) => handleFieldChange('title', event.target.value)}
                  placeholder="Normalization recap"
                  required
                />
              </Box>

              <Box>
                <Text mb={1.5} fontSize="sm" fontWeight="medium" color="scms.ink">
                  Note
                </Text>
                <Textarea
                  value={noteForm.body}
                  onChange={(event) => handleFieldChange('body', event.target.value)}
                  placeholder="Capture the useful detail here..."
                  minH="160px"
                  required
                />
              </Box>

              <Button type="submit" bg="scms.navActive" color="white" _hover={{ opacity: 0.92 }}>
                Save Note
              </Button>
            </VStack>
          </Box>

          <Box bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={5}>
            <Flex align={{ base: 'start', md: 'center' }} justify="space-between" direction={{ base: 'column', md: 'row' }} gap={3} mb={4}>
              <Heading size="md" color="scms.ink">
                Saved Notes
              </Heading>

              <NativeSelectRoot w={{ base: 'full', md: '260px' }}>
                <NativeSelectField
                  value={selectedCourseId}
                  onChange={(event) => setSelectedCourseId(event.target.value)}
                >
                  <option value="all">All courses</option>
                  {courseOptions.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name}
                    </option>
                  ))}
                </NativeSelectField>
                <NativeSelectIndicator />
              </NativeSelectRoot>
            </Flex>

            {visibleNotes.length ? (
              <VStack align="stretch" gap={3}>
                {visibleNotes.map((note) => (
                  <Box key={note.id} borderWidth="1px" borderColor="blackAlpha.100" borderRadius="xl" px={3} py={3}>
                    <Flex align="start" justify="space-between" gap={3}>
                      <Box>
                        <Text fontWeight="semibold" color="scms.ink">
                          {note.title}
                        </Text>
                        <HStack mt={1} gap={2} color="blackAlpha.700" fontSize="xs" wrap="wrap">
                          <Badge bg="blackAlpha.100" color="blackAlpha.800" borderRadius="full" px={2.5} py={1}>
                            {courseNameById.get(String(note.courseId)) || 'Course'}
                          </Badge>
                          <Text>{formatDateTime(note.createdAt)}</Text>
                        </HStack>
                      </Box>
                      <Button size="sm" variant="outline" onClick={() => handleDelete(note.id)}>
                        Delete
                      </Button>
                    </Flex>
                    <Text mt={3} color="blackAlpha.800" whiteSpace="pre-wrap">
                      {note.body}
                    </Text>
                  </Box>
                ))}
              </VStack>
            ) : (
              <Box borderWidth="1px" borderColor="blackAlpha.100" borderRadius="xl" px={4} py={6} bg="blackAlpha.50">
                <Text color="blackAlpha.700">No notes found for this course filter.</Text>
              </Box>
            )}
          </Box>
        </Grid>
      ) : null}
    </VStack>
  );
}

export default NotesPage;
