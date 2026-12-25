import { Suspense } from "react";

import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";

import { TasksClientTable } from "./components/tasks-client-table";
import { TasksTable } from "./components/tasks-table";
import {
  TasksTableControlMenu,
  TasksTableControlMenuSkeleton,
} from "./components/tasks-table-control-menu";
import { TasksTableSkeleton } from "./components/tasks-table-skeleton";
import {
  getEstimatedHoursRange,
  getRecentTasks,
  getTaskFacets,
  getTasks,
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

  if (dataMode === "client") {
    const [data, estimatedHours] = await Promise.all([
      getRecentTasks(),
      getEstimatedHoursRange().catch(() => undefined),
    ]);
    return (
      <TasksClientTable
        data={data}
        estimatedHours={estimatedHours}
        dir={dir}
        filterMode={filterMode}
      />
    );
  }

  const query = tasksTableConfig.parse(searchParams);
  const { filters, joinOperator } = query;
  const [tasks, facets] = await Promise.all([
    getTasks(query).catch(() => ({ error: "The tasks couldn't be loaded." })),
    getTaskFacets({ filters, joinOperator }).catch(() => undefined),
  ]);

  return (
    <TasksTable {...tasks} facets={facets} dir={dir} filterMode={filterMode} />
  );
}
