import Link from "next/link";
import { StatusPage } from "@/components/StatusPage";
import { button } from "@/components/ui/styles";

export default function NotFound() {
  return (
    <StatusPage
      title="Страница не найдена"
      message="Возможно, ссылка устарела или в адресе опечатка."
    >
      <Link href="/clan" className={button("filled", "large")}>
        На страницу клана
      </Link>
    </StatusPage>
  );
}
