@flow:ADM-COLLEGE-VIEW @role:admin @ui-verified
Feature: Search and view colleges
  As a Super Admin I want to find a college and see its listing so that I can manage it.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin searches colleges
    Then I see "College Management"
    When I type in "Search colleges", choose a "Listing type" or "Status filter"
    Then only matching colleges are listed
    And I see "No colleges match" with "Adjust the search or filters, or create a new college." when nothing matches

  Scenario: Admin opens a college
    When I choose "View details"
    Then I see the college profile as the college sees it
    And I see "← Back to colleges" to return

  Scenario: Admin pages the list
    When I choose "Previous" or "Next"
    Then the next or previous page is shown
