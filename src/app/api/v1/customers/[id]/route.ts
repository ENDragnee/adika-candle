import { NextResponse } from "next/server";
import { CanSeeBalance } from "@/features/customers/balance-access";
import type {
  CustomerDTO,
  UpdateCustomerInput,
} from "@/features/customers/validators/customer.schema";
import {
  CustomerSchema,
  ToCustomerDTO,
  UpdateCustomerInputSchema,
  WITH_LOAN_ACCOUNT_INCLUDE,
} from "@/features/customers/validators/customer.schema";
import { Prisma } from "@/generated/prisma/client";
import { ChangedFields } from "@/lib/activity/names";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { prisma } from "@/lib/prisma";

type Params = { id: string };

export const GET = CreateApiRoute<unknown, Params, CustomerDTO>({
  moduleName: "customers",
  requiresAuth: {
    status: true,
    permission: ["customer:manage", "customer:read"],
  },
  responseSchema: CustomerSchema,
  handler: async (_body, session, params) => {
    const customer = await prisma.customer.findUnique({
      where: { id: params?.id },
      include: WITH_LOAN_ACCOUNT_INCLUDE,
    });

    if (!customer) {
      return NextResponse.json(
        { error: "Customer not found" },
        { status: 404 },
      );
    }

    return ToCustomerDTO(customer, CanSeeBalance(session?.permissions));
  },
});

export const PATCH = CreateApiRoute<UpdateCustomerInput, Params, CustomerDTO>({
  moduleName: "customers",
  schema: UpdateCustomerInputSchema,
  requiresAuth: { status: true, permission: "customer:manage" },
  responseSchema: CustomerSchema,
  activity: ({ body, result }) => ({
    type: "customers",
    action:
      body.isActive === false
        ? "customer.deactivate"
        : body.isActive === true
          ? "customer.activate"
          : "customer.update",
    message:
      body.isActive === false
        ? `Deactivated customer ${result.name}`
        : body.isActive === true
          ? `Reactivated customer ${result.name}`
          : `Edited customer ${result.name} (${ChangedFields(body).join(", ")})`,
    entityType: "customer",
    entityId: result.id,
    entityLabel: result.name,
    changes: { ...body },
  }),
  handler: async (body, session, params) => {
    try {
      const customer = await prisma.customer.update({
        where: { id: params?.id },
        data: body,
        include: WITH_LOAN_ACCOUNT_INCLUDE,
      });
      return ToCustomerDTO(customer, CanSeeBalance(session?.permissions));
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2025"
      ) {
        return NextResponse.json(
          { error: "Customer not found" },
          { status: 404 },
        );
      }
      throw err;
    }
  },
});
