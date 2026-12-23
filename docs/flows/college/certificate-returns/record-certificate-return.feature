@flow:COLL-CERT-RETURNS @role:college @ui-verified
Feature: Record a certificate return
  As a college partner I want to record the originals I hold, dispatch or return so that students can track their certificates.

  Background:
    Given I am signed in as a college partner and I open the "Compliance" tab of the college console

  Scenario: College records an application certificate as held
    Then I see "Certificate returns" with "Mark an application's certificates as held, dispatched or received."
    When I mark an application's certificates as "Held"
    And I add the "Courier ref" if any
    And I choose "Save"
    Then the status is saved and appears for the student on their "My Campus" page

  Scenario: College dispatches certificates
    When I change the status to "Dispatched" and add a courier reference
    And I choose "Save"
    Then the status and reference are saved

  Scenario: College marks certificates received back
    When I choose "Received"
    And I choose "Save"
    Then the return is complete

  Scenario: Nothing to return
    Then I see "Nothing to return"
