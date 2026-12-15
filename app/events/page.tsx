"use client";

import eventsInfo from "./events.json";
import { getCurrentDate } from "../libs/toolkit";
import { useLocale } from "../i18n";
import { eventMessages } from "./messages";
import { useState } from "react";
import Pagination from "../ui/commons/pagination";
import {
  InfoAlertCmp,
  SelectionInput,
  TextInput,
} from "../ui/commons/snippets";

type Event = {
  name: string;
  date: string;
  formal_date: string;
  links?: { link: string; type: string }[];
};

const PAGE_SIZE = 8;

export default function Events() {
  const locale = useLocale();
  const t = eventMessages[locale];
  const [search, setSearch] = useState("");
  const [year, setYear] = useState("");
  const [page, setPage] = useState(1);
  const now = getCurrentDate();
  const pastEvents = (eventsInfo as Event[]).filter(
    (ev) => ev.formal_date < now,
  );
  const upcomingEvents = (eventsInfo as Event[]).filter(
    (ev) => ev.formal_date >= now,
  );

  pastEvents.sort((o1: Event, o2: Event) => {
    if (o1.formal_date < o2.formal_date) {
      return 1;
    }
    return -1;
  });

  upcomingEvents.sort((o1: Event, o2: Event) => {
    if (o1.formal_date > o2.formal_date) {
      return 1;
    }
    return -1;
  });

  const years = [
    ...new Set(pastEvents.map((ev) => ev.formal_date.slice(0, 4))),
  ];
  const filteredEvents = pastEvents.filter(
    (ev) =>
      (!year || ev.formal_date.startsWith(year)) &&
      `${ev.name} ${ev.date}`
        .toLocaleLowerCase(locale)
        .includes(search.trim().toLocaleLowerCase(locale)),
  );

  return (
    <div className="col-span-3">
      <p className="header-2">{t.upcoming}</p>
      {upcomingEvents.length === 0 && <InfoAlertCmp body={t.upcomingSoon} />}
      <div className="grid md:grid-cols-4 md:gap-4" key={"upcoming"}>
        {upcomingEvents.map((ev) => {
          return (
            <div className="card-sm" key={`${ev.formal_date}-${ev.name}`}>
              <div key={"name"}>
                <p>{ev.name}</p>
              </div>
              <p key={"date"}>{ev.date}</p>
              {ev.links && (
                <div key={"links"}>
                  {ev.links.map((link) => {
                    return (
                      <a
                        href={link.link}
                        key={"link" + link.type}
                        target={"_blank"}
                      >
                        {link.type}
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="header-2">{t.past}</p>
      <div className="mb-4 grid gap-4 md:grid-cols-2 [&_label]:mb-2 [&_label]:text-sm [&_label]:font-medium [&_input]:h-10 [&_select]:h-10">
        <div>
          <TextInput
            id="past-events-search"
            name="past-events-search"
            type="text"
            required={false}
            labelText={t.search}
            placeHolder={t.searchPlaceholder}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <SelectionInput
          id="past-events-year"
          label={t.year}
          defaultOptionLabel={t.allYears}
          defaultValue=""
          value={year}
          options={years.map((value) => ({ label: value, value }))}
          onSelection={(event) => {
            setYear(event.target.value);
            setPage(1);
          }}
        />
      </div>
      {filteredEvents.length === 0 && <p>{t.noResults}</p>}
      <div className="grid md:grid-cols-4 md:gap-4" key={"past"}>
        {filteredEvents
          .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
          .map((ev) => {
            return (
              <div className="card-sm" key={`${ev.formal_date}-${ev.name}`}>
                <div key={"name"}>
                  <p>{ev.name}</p>
                </div>
                <p key={"date"}>{ev.date}</p>
                {ev.links && (
                  <div key={"links"}>
                    {ev.links.map((link) => {
                      return (
                        <a
                          href={link.link}
                          key={"link" + link.type}
                          target={"_blank"}
                        >
                          {link.type}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
      </div>
      {filteredEvents.length > PAGE_SIZE && (
        <Pagination
          size={PAGE_SIZE}
          page={page}
          total={filteredEvents.length}
          objectName={t.events}
          handlePrevPageClick={() =>
            setPage((current) => Math.max(1, current - 1))
          }
          handleNextPageClick={() =>
            setPage((current) =>
              Math.min(
                Math.ceil(filteredEvents.length / PAGE_SIZE),
                current + 1,
              ),
            )
          }
        />
      )}
    </div>
  );
}
