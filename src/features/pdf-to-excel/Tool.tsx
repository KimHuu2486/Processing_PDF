import { ServerTool } from "../shared/ServerTool";
import step from "./step";
import tool from "./tool";

export default function PdfToExcelTool() {
  return <ServerTool tool={tool} step={step} />;
}
