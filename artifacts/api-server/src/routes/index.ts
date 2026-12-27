import { Router, type IRouter } from "express";
import healthRouter from "./health";
import ucStoreRouter from "./uc-store";

const router: IRouter = Router();

router.use(healthRouter);
router.use(ucStoreRouter);

export default router;
