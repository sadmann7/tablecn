"use server";

import { asc, eq, inArray, not } from "drizzle-orm";
import { updateTag } from "next/cache";

import { db } from "@/db/index";
import { type Task, tasks } from "@/db/schema";
import { takeFirstOrThrow } from "@/db/utils";
import { getErrorMessage } from "@/lib/error";

import type { CreateTaskSchema, UpdateTaskSchema } from "./validations";

import { generateRandomTasks, generateTaskCode } from "./utils";

export async function createTask(input: CreateTaskSchema) {
  try {
    await db.transaction(async (tx) => {
      const takenCodes = await tx.select({ code: tasks.code }).from(tasks);

      const newTask = await tx
        .insert(tasks)
        .values({
          code: generateTaskCode(new Set(takenCodes.map(({ code }) => code))),
          title: input.title,
          status: input.status,
          label: input.label,
          priority: input.priority,
        })
        .returning({
          id: tasks.id,
        })
        .then(takeFirstOrThrow);

      // The oldest task makes room, so the demo keeps the same number of tasks.
      await tx.delete(tasks).where(
        eq(
          tasks.id,
          (
            await tx
              .select({
                id: tasks.id,
              })
              .from(tasks)
              .limit(1)
              .where(not(eq(tasks.id, newTask.id)))
              .orderBy(asc(tasks.createdAt))
              .then(takeFirstOrThrow)
          ).id,
        ),
      );
    });

    updateTag("tasks");

    return {
      data: null,
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error: getErrorMessage(error),
    };
  }
}

export async function updateTask(input: UpdateTaskSchema & { id: string }) {
  try {
    await db
      .update(tasks)
      .set({
        title: input.title,
        label: input.label,
        status: input.status,
        priority: input.priority,
        estimatedHours: input.estimatedHours,
      })
      .where(eq(tasks.id, input.id))
      .returning({ id: tasks.id })
      .then(takeFirstOrThrow);

    updateTag("tasks");

    return {
      data: null,
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error: getErrorMessage(error),
    };
  }
}

export async function updateTasks(input: {
  ids: string[];
  label?: Task["label"];
  status?: Task["status"];
  priority?: Task["priority"];
}) {
  try {
    await db
      .update(tasks)
      .set({
        label: input.label,
        status: input.status,
        priority: input.priority,
      })
      .where(inArray(tasks.id, input.ids))
      .returning({ id: tasks.id })
      .then(takeFirstOrThrow);

    updateTag("tasks");

    return {
      data: null,
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error: getErrorMessage(error),
    };
  }
}

export async function deleteTask(input: { id: string }) {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(tasks).where(eq(tasks.id, input.id));

      const takenCodes = await tx.select({ code: tasks.code }).from(tasks);

      // A fresh task takes its place, so the demo keeps the same number of tasks.
      await tx.insert(tasks).values(
        generateRandomTasks(
          1,
          takenCodes.map(({ code }) => code),
        ),
      );
    });

    updateTag("tasks");

    return {
      data: null,
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error: getErrorMessage(error),
    };
  }
}

export async function deleteTasks(input: { ids: string[] }) {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(tasks).where(inArray(tasks.id, input.ids));

      const takenCodes = await tx.select({ code: tasks.code }).from(tasks);

      // Fresh tasks take their place, so the demo keeps the same number of tasks.
      await tx.insert(tasks).values(
        generateRandomTasks(
          input.ids.length,
          takenCodes.map(({ code }) => code),
        ),
      );
    });

    updateTag("tasks");

    return {
      data: null,
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error: getErrorMessage(error),
    };
  }
}
