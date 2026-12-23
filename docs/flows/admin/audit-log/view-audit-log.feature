@flow:ADM-AUDIT-VIEW @role:admin @ui-verified
Feature: Filter and view the audit log
  As a Super Admin I want to search and filter the audit log so that I can see who did what and when.

  Background:
    Given I am signed in as a Super Admin and I open the "Audit Log" tab of the Admin console

  Scenario: Admin sees the audit log
    Then I see "Audit Log" with columns "Time", "Actor", "Role", "Action", "Resource" and "Result"
    And I can choose "Filter by role" and "Filter by result", or type in "Search action, resource, email"

  Scenario: Admin narrows the list
    When I choose a role in "Filter by role"
    Then only entries by that role are shown

  Scenario: Nothing matches
    When no entry matches the filters
    Then I see "No audit entries" and "Nothing matches these filters."

  Scenario: The log cannot load
    Given the audit log fails to load
    Then I see "Could not load the audit log."
