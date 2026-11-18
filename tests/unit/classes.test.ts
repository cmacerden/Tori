import { expect, it } from "vitest";
import { classInputSchema } from "../../packages/contracts/src/auth";
it.each([{ name: "" }, { name: " ".repeat(3) }, { name: "x".repeat(121) }])("rejects unusable class names %j", input => expect(classInputSchema.safeParse(input).success).toBe(false));
it("accepts and trims a class name", () => expect(classInputSchema.parse({ name: "  Mathematics  " }).name).toBe("Mathematics"));