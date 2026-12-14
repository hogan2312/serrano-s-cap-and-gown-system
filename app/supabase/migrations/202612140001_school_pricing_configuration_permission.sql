-- Allow the same configuration managers who maintain school-year setup
-- to view and maintain the school rental price stored for each academic year.
-- Existing rental and finance records are preserved.

DROP POLICY IF EXISTS rental_prices_operations_read ON public.rental_prices;
CREATE POLICY rental_prices_operations_read
ON public.rental_prices
FOR SELECT
TO authenticated
USING (
  private.has_permission('operations.read')
  OR private.has_permission('operations.manage')
  OR private.has_permission('system.manage_configuration')
);

DROP POLICY IF EXISTS rental_prices_operations_insert ON public.rental_prices;
CREATE POLICY rental_prices_operations_insert
ON public.rental_prices
FOR INSERT
TO authenticated
WITH CHECK (
  private.has_permission('operations.manage')
  OR private.has_permission('system.manage_configuration')
);

DROP POLICY IF EXISTS rental_prices_operations_update ON public.rental_prices;
CREATE POLICY rental_prices_operations_update
ON public.rental_prices
FOR UPDATE
TO authenticated
USING (
  private.has_permission('operations.manage')
  OR private.has_permission('system.manage_configuration')
)
WITH CHECK (
  private.has_permission('operations.manage')
  OR private.has_permission('system.manage_configuration')
);

DROP POLICY IF EXISTS rental_packages_operations_read ON public.rental_packages;
CREATE POLICY rental_packages_operations_read
ON public.rental_packages
FOR SELECT
TO authenticated
USING (
  private.has_permission('operations.read')
  OR private.has_permission('operations.manage')
  OR private.has_permission('system.manage_configuration')
);

DROP POLICY IF EXISTS rental_packages_operations_insert ON public.rental_packages;
CREATE POLICY rental_packages_operations_insert
ON public.rental_packages
FOR INSERT
TO authenticated
WITH CHECK (
  private.has_permission('operations.manage')
  OR private.has_permission('system.manage_configuration')
);

DROP POLICY IF EXISTS rental_packages_operations_update ON public.rental_packages;
CREATE POLICY rental_packages_operations_update
ON public.rental_packages
FOR UPDATE
TO authenticated
USING (
  private.has_permission('operations.manage')
  OR private.has_permission('system.manage_configuration')
)
WITH CHECK (
  private.has_permission('operations.manage')
  OR private.has_permission('system.manage_configuration')
);

DROP POLICY IF EXISTS school_academic_years_operations_read ON public.school_academic_years;
CREATE POLICY school_academic_years_operations_read
ON public.school_academic_years
FOR SELECT
TO authenticated
USING (
  private.has_permission('operations.read')
  OR private.has_permission('operations.manage')
  OR private.has_permission('system.manage_configuration')
);
