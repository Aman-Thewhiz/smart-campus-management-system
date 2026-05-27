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
  Heading,
  HStack,
  Icon,
  SimpleGrid,
  Skeleton,
  Text,
  VStack,
} from '@chakra-ui/react';
import { FiBookOpen, FiCalendar, FiCheckCircle, FiClipboard, FiFileText } from 'react-icons/fi';
import PagePlaceholder from '../components/PagePlaceholder';
import useAuth from '../hooks/useAuth';
import apiClient from '../lib/apiClient';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'todo', label: 'To Do' },
  { key: 'in-progress', label: 'In Progress' },
  { key: 'done', label: 'Done' },
];

async function fetchMyCourses() {
  const response = await apiClient.get('/enrollments/my-courses');
  return response?.data?.data || [];
}

async function fetchAttendanceSummary() {
  const response = await apiClient.get('/attendance/my-summary');
  return response?.data?.data || { courses: [] };
}

async function fetchLatestNotices() {
  const response = await apiClient.get('/notices', {
    params: {
      page: 1,
      limit: 4,
    },
  });

  return response?.data?.data?.items || [];
}

function getErrorMessage(error, fallbackMessage) {
  return error?.response?.data?.message || error?.message || fallbackMessage;
}

function buildAcademicTasks({ enrollments, attendanceCourses, notices }) {
  const attendanceByCourseId = new Map();

  attendanceCourses.forEach((attendanceCourse) => {
    if (attendanceCourse?.course?.id) {
      attendanceByCourseId.set(Number(attendanceCourse.course.id), attendanceCourse.summary || {});
    }
  });

  const courseTasks = enrollments.map((enrollment) => {
    const course = enrollment.course || {};
    const attendanceSummary =
      attendanceByCourseId.get(Number(course.id)) || enrollment.attendanceSummary || {};
    const attendancePercentage = Number(
      attendanceSummary.percentage ?? attendanceSummary.attendancePercentage ?? 0
    );
    const needsAttendanceFocus = attendancePercentage > 0 && attendancePercentage < 75;

    return {
      id: `course-${course.id}`,
      title: needsAttendanceFocus
        ? `Stabilize attendance in ${course.courseName}`
        : `Review ${course.courseName}`,
      meta: `${course.credits || 0} credits | ${course.facultyName || 'Faculty TBA'}`,
      status: needsAttendanceFocus ? 'in-progress' : 'todo',
      tone: needsAttendanceFocus ? 'orange' : 'dark',
      icon: needsAttendanceFocus ? FiCalendar : FiBookOpen,
    };
  });

  const noticeTasks = notices.map((notice) => ({
    id: `notice-${notice.id}`,
    title: `Read notice: ${notice.title}`,
    meta: notice.targetRole === 'all' ? 'Campus notice' : `${notice.targetRole} notice`,
    status: 'todo',
    tone: 'dark',
    icon: FiFileText,
  }));

  return [
    ...courseTasks,
    ...noticeTasks,
    {
      id: 'weekly-wrap',
      title: 'Check weekly timetable and plan study blocks',
      meta: 'A steady weekly review keeps attendance and grades predictable.',
      status: 'done',
      tone: 'green',
      icon: FiCheckCircle,
    },
  ];
}

function getStatusBadge(task) {
  if (task.status === 'done') {
    return { label: 'Done', bg: 'green.100', color: 'green.800' };
  }

  if (task.status === 'in-progress') {
    return { label: 'In Progress', bg: 'orange.100', color: 'orange.800' };
  }

  return { label: 'To Do', bg: 'blackAlpha.800', color: 'white' };
}

function TaskCard({ task }) {
  const badge = getStatusBadge(task);
  const iconBg = task.tone === 'green' ? 'green.100' : task.tone === 'orange' ? 'orange.100' : 'blackAlpha.100';
  const iconColor = task.tone === 'green' ? 'green.700' : task.tone === 'orange' ? 'orange.700' : 'blackAlpha.700';

  return (
    <Box bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={4}>
      <Flex align="start" justify="space-between" gap={3}>
        <HStack align="start" gap={3}>
          <Flex w="36px" h="36px" borderRadius="full" bg={iconBg} color={iconColor} align="center" justify="center">
            <Icon as={task.icon} boxSize={4} />
          </Flex>
          <Box>
            <Text fontWeight="semibold" color="scms.ink">
              {task.title}
            </Text>
            <Text mt={1} fontSize="sm" color="blackAlpha.700">
              {task.meta}
            </Text>
          </Box>
        </HStack>
        <Badge bg={badge.bg} color={badge.color} borderRadius="full" px={2.5} py={1}>
          {badge.label}
        </Badge>
      </Flex>
    </Box>
  );
}

function LoadingStack() {
  return (
    <VStack align="stretch" gap={3}>
      {Array.from({ length: 4 }).map((_, index) => (
        <Box key={index} bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={4}>
          <VStack align="stretch" gap={3}>
            <Skeleton height="18px" borderRadius="md" />
            <Skeleton height="14px" borderRadius="md" />
          </VStack>
        </Box>
      ))}
    </VStack>
  );
}

function TasksPage() {
  const { user } = useAuth();
  const [activeFilter, setActiveFilter] = useState('all');

  const coursesQuery = useQuery({
    queryKey: ['student-tasks', 'courses'],
    queryFn: fetchMyCourses,
    enabled: user?.role === 'student',
  });

  const attendanceQuery = useQuery({
    queryKey: ['student-tasks', 'attendance-summary'],
    queryFn: fetchAttendanceSummary,
    enabled: user?.role === 'student',
  });

  const noticesQuery = useQuery({
    queryKey: ['student-tasks', 'latest-notices'],
    queryFn: fetchLatestNotices,
    enabled: user?.role === 'student',
  });

  const tasks = useMemo(
    () =>
      buildAcademicTasks({
        enrollments: coursesQuery.data || [],
        attendanceCourses: attendanceQuery.data?.courses || [],
        notices: noticesQuery.data || [],
      }),
    [attendanceQuery.data?.courses, coursesQuery.data, noticesQuery.data]
  );

  const visibleTasks = useMemo(
    () => tasks.filter((task) => activeFilter === 'all' || task.status === activeFilter),
    [activeFilter, tasks]
  );

  if (user?.role !== 'student') {
    return (
      <PagePlaceholder
        title="Tasks"
        description="Task planning is available for student accounts."
      />
    );
  }

  const isLoading = coursesQuery.isPending || attendanceQuery.isPending || noticesQuery.isPending;
  const error = coursesQuery.error || attendanceQuery.error || noticesQuery.error;

  return (
    <VStack align="stretch" gap={6}>
      <Flex align={{ base: 'start', md: 'center' }} justify="space-between" direction={{ base: 'column', md: 'row' }} gap={3}>
        <Box>
          <Heading size="lg" color="scms.ink">
            Academic Tasks
          </Heading>
          <Text mt={1} color="blackAlpha.700">
            A focused checklist built from your courses, attendance, and notices.
          </Text>
        </Box>

        <Badge bg="blackAlpha.900" color="white" borderRadius="full" px={3} py={1.5}>
          {visibleTasks.length} visible
        </Badge>
      </Flex>

      <HStack gap={2} wrap="wrap">
        {FILTERS.map((filter) => (
          <Button
            key={filter.key}
            size="sm"
            borderRadius="full"
            variant={activeFilter === filter.key ? 'solid' : 'outline'}
            bg={activeFilter === filter.key ? 'scms.navActive' : 'white'}
            color={activeFilter === filter.key ? 'white' : 'scms.ink'}
            borderColor="blackAlpha.200"
            onClick={() => setActiveFilter(filter.key)}
          >
            {filter.label}
          </Button>
        ))}
      </HStack>

      {isLoading ? <LoadingStack /> : null}

      {error ? (
        <AlertRoot status="error" borderRadius="xl" borderWidth="1px">
          <AlertIndicator />
          <AlertContent>
            <AlertTitle>Unable to build tasks</AlertTitle>
            <AlertDescription>{getErrorMessage(error, 'Please refresh and try again.')}</AlertDescription>
          </AlertContent>
        </AlertRoot>
      ) : null}

      {!isLoading && !error ? (
        visibleTasks.length ? (
          <SimpleGrid columns={{ base: 1, xl: 2 }} gap={4}>
            {visibleTasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
          </SimpleGrid>
        ) : (
          <Box bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={6}>
            <HStack gap={3}>
              <Icon as={FiClipboard} boxSize={5} color="blackAlpha.600" />
              <Text color="blackAlpha.700">No tasks match this filter.</Text>
            </HStack>
          </Box>
        )
      ) : null}
    </VStack>
  );
}

export default TasksPage;
