import { Suspense } from "react";

import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";

import { TasksTable } from "./components/tasks-table";
import {
  TasksTableControlMenu,
  TasksTableControlMenuSkeleton,
} from "./components/tasks-table-control-menu";
import { TasksTableSkeleton } from "./components/tasks-table-skeleton";
import {
  getEstimatedHoursRange,
  getRecentTasks,
  getTaskPriorityCounts,
  getTasks,
  getTaskStatusCounts,
} from "./lib/queries";
import { searchParamsCache, tasksTableConfig } from "./lib/validations";

export default function IndexPage(props: PageProps<"/">) {
  return (
    <div className="container flex flex-col gap-4 py-4">
      <PageIntro pathname="/" />
      <JsonLd pathname="/" />
      <Suspense fallback={<TasksTableControlMenuSkeleton />}>
        <TasksTableControlMenu />
      </Suspense>
      <Suspense fallback={<TasksTableSkeleton />}>
        <TasksTableWrapper {...props} />
      </Suspense>
    </div>
  );
}

async function TasksTableWrapper(props: PageProps<"/">) {
  const searchParams = await props.searchParams;
  const { dataMode, dir, filterMode } = searchParamsCache.parse(searchParams);

  const query = tasksTableConfig.parse(searchParams);
  const tasksPromise =
    dataMode === "client"
      ? getRecentTasks().then((data) => ({ data, rowCount: data.length }))
      : getTasks(query).catch(() => ({
          error: "The tasks couldn't be loaded.",
        }));

  const promises = Promise.all([tasksPromise, getEstimatedHoursRange()]);
  const facetInput = {
    filters: query.filters,
    joinOperator: query.joinOperator,
  };
  const countsPromise =
    dataMode === "client"
      ? null
      : Promise.all([
          getTaskStatusCounts(facetInput),
          getTaskPriorityCounts(facetInput),
        ]);

  return (
    <TasksTable
      key={dataMode}
      dataMode={dataMode}
      dir={dir}
      filterMode={filterMode}
      promises={promises}
      countsPromise={countsPromise}
    />
  );
}
