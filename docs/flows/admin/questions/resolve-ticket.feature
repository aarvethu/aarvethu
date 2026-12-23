@flow:ADM-QUESTIONS-RESOLVE @role:admin @ui-verified
Feature: Mark a support ticket resolved
  As a Super Admin I want to mark a support ticket resolved once it is answered.

  Background:
    Given I am signed in as a Super Admin and I open the "Questions" tab of the Admin console

  Scenario: Admin resolves a ticket
    Given an open ticket is listed under "Support tickets"
    When I choose "Mark resolved"
    Then the ticket shows as "closed"
    And the "Mark resolved" button is no longer shown for that ticket

  Scenario: A closed ticket stays closed
    Given a ticket shows as "closed"
    Then it has no "Mark resolved" button
