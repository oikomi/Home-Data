import { protectedProcedure, publicProcedure, router } from "../index";
import { shenzhenRouter } from "./shenzhen";

export const appRouter = router({
	shenzhen: shenzhenRouter,
	healthCheck: publicProcedure.query(() => "OK"),
	privateData: protectedProcedure.query(({ ctx }) => ({
		message: "This is private",
		user: ctx.session.user,
	})),
});
export type AppRouter = typeof appRouter;
