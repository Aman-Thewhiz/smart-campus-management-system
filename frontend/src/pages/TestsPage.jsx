import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertContent,
  AlertDescription,
  AlertIndicator,
  AlertRoot,
  AlertTitle,
  Badge,
  Box,
  Flex,
  Heading,
  HStack,
  Icon,
  SimpleGrid,
  Skeleton,
  TableBody,
  TableCell,
  TableColumnHeader,
  TableHeader,
  TableRoot,
  TableRow,
  TableScrollArea,
  Text,
  VStack,
} from '@chakra-ui/react';
import { FiAward, FiBookOpen, FiTarget, FiTrendingUp } from 'react-icons/fi';
import PagePlaceholder from '../components/PagePlaceholder';
import useAuth from '../hooks/useAuth';
import apiClient from '../lib/apiClient';

async function fetchMyResults() {
  const response = await apiClient.get('/results/my-results');
  return response?.data?.data || { semesters: [], cumulative: null };
}

async function fetchMyCourses() {
  const response = await apiClient.get('/enrollments/my-courses');
  return response?.data?.data || [];
}

function getErrorMessage(error, fallbackMessage) {
  return error?.response?.data?.message || error?.message || fallbackMessage;
}

function flattenResults(semesters = []) {
  return semesters.flatMap((semester) =>
    (semester.results || []).map((result) => ({
      ...result,
      semester: semester.semester,
    }))
  );
}

function getGradeTone(grade) {
  if (grade === 'A') {
    return { bg: 'green.100', color: 'green.800', label: 'Strong' };
  }

  if (grade === 'B' || grade === 'C') {
    return { bg: 'orange.100', color: 'orange.800', label: 'Stable' };
  }

  return { bg: 'red.100', color: 'red.800', label: 'Focus' };
}

function getPreparationPlan(enrollments, results) {
  const gradedCourseIds = new Set(results.map((result) => Number(result.course?.id)).filter(Boolean));
  const ungradedCourses = enrollments.filter((enrollment) => !gradedCourseIds.has(Number(enrollment.course?.id)));

  return ungradedCourses.slice(0, 4).map((enrollment) => ({
    id: enrollment.course?.id,
    courseName: enrollment.course?.courseName || 'Course',
    facultyName: enrollment.course?.facultyName || 'Faculty TBA',
    credits: enrollment.course?.credits || 0,
  }));
}

function MetricCard({ title, value, detail, icon }) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={5}>
      <Flex align="start" justify="space-between" gap={3}>
        <Box>
          <Text fontSize="sm" color="blackAlpha.700">
            {title}
          </Text>
          <Heading size="lg" mt={2} color="scms.ink">
            {value}
          </Heading>
        </Box>
        <Flex w="34px" h="34px" borderRadius="full" bg="blackAlpha.100" align="center" justify="center">
          <Icon as={icon} boxSize={4} color="blackAlpha.700" />
        </Flex>
      </Flex>
      <Text mt={3} fontSize="sm" color="blackAlpha.700">
        {detail}
      </Text>
    </Box>
  );
}

function LoadingGrid() {
  return (
    <SimpleGrid columns={{ base: 1, md: 3 }} gap={4}>
      {Array.from({ length: 3 }).map((_, index) => (
        <Box key={index} bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={5}>
          <VStack align="stretch" gap={3}>
            <Skeleton height="18px" borderRadius="md" />
            <Skeleton height="28px" borderRadius="md" />
            <Skeleton height="14px" borderRadius="md" />
          </VStack>
        </Box>
      ))}
    </SimpleGrid>
  );
}

function TestsPage() {
  const { user } = useAuth();

  const resultsQuery = useQuery({
    queryKey: ['student-tests', 'results'],
    queryFn: fetchMyResults,
    enabled: user?.role === 'student',
  });

  const coursesQuery = useQuery({
    queryKey: ['student-tests', 'courses'],
    queryFn: fetchMyCourses,
    enabled: user?.role === 'student',
  });

  const allResults = useMemo(
    () => flattenResults(resultsQuery.data?.semesters || []),
    [resultsQuery.data?.semesters]
  );

  const preparationPlan = useMemo(
    () => getPreparationPlan(coursesQuery.data || [], allResults),
    [allResults, coursesQuery.data]
  );

  if (user?.role !== 'student') {
    return (
      <PagePlaceholder
        title="Tests"
        description="Assessment insights are available for student accounts."
      />
    );
  }

  const isLoading = resultsQuery.isPending || coursesQuery.isPending;
  const error = resultsQuery.error || coursesQuery.error;
  const gradedCourses = Number(resultsQuery.data?.cumulative?.gradedCourses || allResults.length || 0);
  const averageMarks = allResults.length
    ? allResults.reduce((sum, result) => sum + Number(result.marks || 0), 0) / allResults.length
    : 0;

  return (
    <VStack align="stretch" gap={6}>
      <Box>
        <Heading size="lg" color="scms.ink">
          Tests & Assessment Insights
        </Heading>
        <Text mt={1} color="blackAlpha.700">
          Grade history and preparation focus for your enrolled courses.
        </Text>
      </Box>

      {isLoading ? <LoadingGrid /> : null}

      {error ? (
        <AlertRoot status="error" borderRadius="xl" borderWidth="1px">
          <AlertIndicator />
          <AlertContent>
            <AlertTitle>Unable to load assessment data</AlertTitle>
            <AlertDescription>{getErrorMessage(error, 'Please refresh and try again.')}</AlertDescription>
          </AlertContent>
        </AlertRoot>
      ) : null}

      {!isLoading && !error ? (
        <>
          <SimpleGrid columns={{ base: 1, md: 3 }} gap={4}>
            <MetricCard
              title="Cumulative GPA"
              value={Number(resultsQuery.data?.cumulative?.gpa || 0).toFixed(2)}
              detail={`${gradedCourses} graded courses on record`}
              icon={FiTrendingUp}
            />
            <MetricCard
              title="Average Marks"
              value={averageMarks ? averageMarks.toFixed(1) : '0.0'}
              detail="Calculated from published results"
              icon={FiTarget}
            />
            <MetricCard
              title="Courses To Prepare"
              value={preparationPlan.length}
              detail="Enrolled courses without a published result yet"
              icon={FiBookOpen}
            />
          </SimpleGrid>

          <Box bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={5}>
            <Flex align="center" justify="space-between" mb={4} gap={3}>
              <Heading size="md" color="scms.ink">
                Published Results
              </Heading>
              <Badge bg="blackAlpha.100" color="blackAlpha.800" borderRadius="full" px={2.5} py={1}>
                {allResults.length} records
              </Badge>
            </Flex>

            {allResults.length ? (
              <TableScrollArea>
                <TableRoot size="sm">
                  <TableHeader>
                    <TableRow>
                      <TableColumnHeader>Course</TableColumnHeader>
                      <TableColumnHeader>Semester</TableColumnHeader>
                      <TableColumnHeader textAlign="right">Marks</TableColumnHeader>
                      <TableColumnHeader textAlign="center">Grade</TableColumnHeader>
                      <TableColumnHeader>Status</TableColumnHeader>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allResults.map((result) => {
                      const gradeTone = getGradeTone(result.grade);

                      return (
                        <TableRow key={`${result.course?.id}-${result.semester}-${result.id}`}>
                          <TableCell>{result.course?.courseName || 'Course'}</TableCell>
                          <TableCell>{result.semester}</TableCell>
                          <TableCell textAlign="right">{Number(result.marks || 0).toFixed(1)}</TableCell>
                          <TableCell textAlign="center">
                            <Badge bg="blackAlpha.900" color="white" borderRadius="full" px={2.5} py={1}>
                              {result.grade}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge bg={gradeTone.bg} color={gradeTone.color} borderRadius="full" px={2.5} py={1}>
                              {gradeTone.label}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </TableRoot>
              </TableScrollArea>
            ) : (
              <Text color="blackAlpha.700">No published test results yet.</Text>
            )}
          </Box>

          <Box bg="white" borderWidth="1px" borderColor="blackAlpha.100" borderRadius="card" boxShadow="card" p={5}>
            <Flex align="center" justify="space-between" mb={4} gap={3}>
              <Heading size="md" color="scms.ink">
                Preparation Focus
              </Heading>
              <Icon as={FiAward} boxSize={5} color="blackAlpha.600" />
            </Flex>

            {preparationPlan.length ? (
              <SimpleGrid columns={{ base: 1, md: 2 }} gap={3}>
                {preparationPlan.map((course) => (
                  <Box key={course.id} borderWidth="1px" borderColor="blackAlpha.100" borderRadius="xl" px={3} py={3}>
                    <Text fontWeight="semibold" color="scms.ink">
                      {course.courseName}
                    </Text>
                    <HStack mt={1} gap={2} color="blackAlpha.700" fontSize="sm">
                      <Text>{course.facultyName}</Text>
                      <Text>|</Text>
                      <Text>{course.credits} credits</Text>
                    </HStack>
                  </Box>
                ))}
              </SimpleGrid>
            ) : (
              <Text color="blackAlpha.700">Every enrolled course currently has a published result.</Text>
            )}
          </Box>
        </>
      ) : null}
    </VStack>
  );
}

export default TestsPage;
