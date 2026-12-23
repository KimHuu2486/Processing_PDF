import { degrees, PDFDocument, PDFName, PDFString, rgb } from "@cantoo/pdf-lib";

/** A form with every kind of field, made by the form writer of pdf-lib. */
export async function formDocument(): Promise<PDFDocument> {
  const document = await PDFDocument.create({ updateMetadata: false });
  const page = document.addPage([400, 500]);
  const second = document.addPage([400, 500]);
  const form = document.getForm();
  const look = { borderWidth: 1, borderColor: rgb(0, 0, 0), backgroundColor: rgb(1, 1, 1) };
  const name = form.createTextField("nguoi.ten");
  name.setText("Old");
  name.addToPage(page, { x: 20, y: 440, width: 200, height: 24, ...look });
  name.addToPage(second, { x: 20, y: 440, width: 200, height: 24, ...look });
  name.acroField.dict.set(PDFName.of("DV"), PDFString.of("Mac dinh"));
  name.acroField.dict.set(PDFName.of("TU"), PDFString.of("Your name"));
  const note = form.createTextField("nguoi.ghichu");
  note.enableMultiline();
  note.addToPage(page, { x: 20, y: 340, width: 200, height: 80, ...look });
  const code = form.createTextField("ma");
  code.setMaxLength(6);
  code.enableCombing();
  code.addToPage(page, { x: 20, y: 300, width: 120, height: 20, ...look });
  const turned = form.createTextField("xoay");
  turned.addToPage(page, { x: 340, y: 300, width: 150, height: 24, rotate: degrees(90), ...look });
  form.createCheckBox("dongy").addToPage(page, { x: 20, y: 260, width: 16, height: 16, ...look });
  const radio = form.createRadioGroup("gioitinh");
  radio.addOptionToPage("Nam", page, { x: 20, y: 230, width: 16, height: 16, ...look });
  radio.addOptionToPage("Nữ", page, { x: 60, y: 230, width: 16, height: 16, ...look });
  const city = form.createDropdown("tinh");
  city.setOptions(["Hà Nội", "Đà Nẵng"]);
  city.addToPage(page, { x: 20, y: 190, width: 150, height: 20, ...look });
  const list = form.createOptionList("mon");
  list.setOptions(["Toán", "Lý", "Hóa"]);
  list.enableMultiselect();
  list.addToPage(page, { x: 20, y: 110, width: 150, height: 60, ...look });
  const locked = form.createTextField("khoa");
  locked.setText("Fixed");
  locked.enableReadOnly();
  locked.addToPage(page, { x: 20, y: 70, width: 150, height: 20, ...look });
  const password = form.createTextField("matkhau");
  password.enablePassword();
  password.addToPage(page, { x: 20, y: 40, width: 150, height: 20, ...look });
  return document;
}
