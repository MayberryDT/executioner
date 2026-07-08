CREATE EXTENSION IF NOT EXISTS "pg_graphql";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "plpgsql";
CREATE EXTENSION IF NOT EXISTS "supabase_vault";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";
BEGIN;

--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 18.1

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


SET default_table_access_method = heap;

--
-- Name: buckets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.buckets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: checklist_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.checklist_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    outcome_id uuid NOT NULL,
    title text NOT NULL,
    status text DEFAULT 'todo'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT checklist_items_status_check CHECK ((status = ANY (ARRAY['todo'::text, 'done'::text, 'killed'::text])))
);


--
-- Name: constraint_markers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.constraint_markers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    start_date date NOT NULL,
    end_date date,
    capacity_percent integer DEFAULT 100 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT constraint_markers_capacity_percent_check CHECK (((capacity_percent >= 0) AND (capacity_percent <= 100)))
);


--
-- Name: outcomes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.outcomes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    date date NOT NULL,
    bucket text NOT NULL,
    size text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    notes text,
    kill_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    executed_at timestamp with time zone,
    CONSTRAINT outcomes_size_check CHECK ((size = ANY (ARRAY['S'::text, 'M'::text, 'L'::text]))),
    CONSTRAINT outcomes_status_check CHECK ((status = ANY (ARRAY['active'::text, 'done'::text, 'killed'::text])))
);


--
-- Name: playbooks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.playbooks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    scope text DEFAULT 'global'::text NOT NULL,
    bucket text,
    content text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT playbooks_scope_check CHECK ((scope = ANY (ARRAY['global'::text, 'bucket_specific'::text])))
);


--
-- Name: buckets buckets_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buckets
    ADD CONSTRAINT buckets_name_key UNIQUE (name);


--
-- Name: buckets buckets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.buckets
    ADD CONSTRAINT buckets_pkey PRIMARY KEY (id);


--
-- Name: checklist_items checklist_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_items
    ADD CONSTRAINT checklist_items_pkey PRIMARY KEY (id);


--
-- Name: constraint_markers constraint_markers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.constraint_markers
    ADD CONSTRAINT constraint_markers_pkey PRIMARY KEY (id);


--
-- Name: outcomes outcomes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outcomes
    ADD CONSTRAINT outcomes_pkey PRIMARY KEY (id);


--
-- Name: playbooks playbooks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.playbooks
    ADD CONSTRAINT playbooks_pkey PRIMARY KEY (id);


--
-- Name: idx_checklist_items_outcome; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_checklist_items_outcome ON public.checklist_items USING btree (outcome_id);


--
-- Name: idx_constraint_markers_dates; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_constraint_markers_dates ON public.constraint_markers USING btree (start_date, end_date);


--
-- Name: idx_outcomes_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outcomes_date ON public.outcomes USING btree (date);


--
-- Name: idx_outcomes_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outcomes_status ON public.outcomes USING btree (status);


--
-- Name: playbooks update_playbooks_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER update_playbooks_updated_at BEFORE UPDATE ON public.playbooks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


--
-- Name: checklist_items checklist_items_outcome_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_items
    ADD CONSTRAINT checklist_items_outcome_id_fkey FOREIGN KEY (outcome_id) REFERENCES public.outcomes(id) ON DELETE CASCADE;


--
-- Name: buckets Allow all access to buckets; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow all access to buckets" ON public.buckets USING (true) WITH CHECK (true);


--
-- Name: checklist_items Allow all access to checklist_items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow all access to checklist_items" ON public.checklist_items USING (true) WITH CHECK (true);


--
-- Name: constraint_markers Allow all access to constraint_markers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow all access to constraint_markers" ON public.constraint_markers USING (true) WITH CHECK (true);


--
-- Name: outcomes Allow all access to outcomes; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow all access to outcomes" ON public.outcomes USING (true) WITH CHECK (true);


--
-- Name: playbooks Allow all access to playbooks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Allow all access to playbooks" ON public.playbooks USING (true) WITH CHECK (true);


--
-- Name: buckets; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.buckets ENABLE ROW LEVEL SECURITY;

--
-- Name: checklist_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.checklist_items ENABLE ROW LEVEL SECURITY;

--
-- Name: constraint_markers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.constraint_markers ENABLE ROW LEVEL SECURITY;

--
-- Name: outcomes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.outcomes ENABLE ROW LEVEL SECURITY;

--
-- Name: playbooks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.playbooks ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--
