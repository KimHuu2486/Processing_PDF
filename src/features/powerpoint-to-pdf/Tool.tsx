import { ServerTool } from "../shared/ServerTool";
import step from "./step";
import tool from "./tool";

export default function PowerpointToPdfTool() {
  return <ServerTool tool={tool} step={step} />;
}
