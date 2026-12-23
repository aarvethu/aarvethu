@flow:ADM-PARTNER-REQ-VIEW @role:admin @ui-verified
Feature: View college requests
  As a Super Admin I want to see partner requests from the public partner page so that I can follow them up.

  Background:
    Given I am signed in as a Super Admin and I open the "Partner Requests" tab of the Admin console

  Scenario: Admin sees partner requests
    Then I see "Partner Requests"
    And I see requests of type "College Partner", "Learning Partner", "Career Partner" and "Student Guide"
    And I see "All tracks" and "All statuses" filters with "Pending", "Contacted" and "Approved"
    And I see "No partner requests yet" when there are none

  Scenario: Admin opens a request
    When I choose a request
    Then I see the contact details such as the name, email, phone and organisation
    And I can move its status

  Scenario: Requests cannot load
    Then I see the failure message with "Please retry in a moment."
