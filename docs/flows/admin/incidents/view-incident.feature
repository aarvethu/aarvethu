@flow:ADM-INCIDENT-VIEW @role:admin @ui-verified
Feature: View incidents and open an incident detail
  As a Super Admin I want to see recent incidents and open one so that I can understand what went wrong.

  Background:
    Given I am signed in as a Super Admin and I open the "Incidents" tab of the Admin console

  Scenario: Admin sees the incident overview
    Then I see "Incidents"
    And I see "24-hour trend", "Critical 24h", "Total incidents" and "Unresolved" summary cards
    And I can filter by "Severity", "Source" and "Status", choose "Last 24h", and use "Search"

  Scenario: Admin opens an incident
    When I choose an incident in the list
    Then I see its "Incident code", "Correlation id", "Service / env", "Client IP", "User agent", "Error message", "Stack trace", "Occurrences", "First seen", "Last seen" and "Status / duration"
    And I can choose "Copy code" or "Copy correlation"

  Scenario: Nothing matches the filter
    When no incident matches my filter
    Then I see "Nothing matches the current filter. A calm incident log is a healthy one."

  Scenario: There are no incidents
    Given no incidents have been recorded
    Then I see "No incidents"
